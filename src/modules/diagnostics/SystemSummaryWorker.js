const Link = require('../../models/Link');
const ConversionBatch = require('../../models/ConversionBatch');
const BroadcastTask = require('../../models/BroadcastTask');
const DeletionTask = require('../../models/DeletionTask');
const ConfigManager = require('../../core/config/ConfigManager');
const ClientManager = require('../../core/telegram/ClientManager');
const MediaDownloader = require('../media/MediaDownloader');
const TelegramRateLimitManager = require('../../core/telegram/TelegramRateLimitManager');
const Logger = require('../../core/logging/Logger');
const BatchBuilder = require('../conversion/BatchBuilder');
const BroadcastTaskCreator = require('../broadcast/BroadcastTaskCreator');
const BroadcastWorker = require('../broadcast/BroadcastWorker');
const DeletionWorker = require('../broadcast/DeletionWorker');
const MediaCleanupWorker = require('../media/MediaCleanupWorker');
const fs = require('fs');
const path = require('path');

class SystemSummaryWorker {
  constructor() {
    this.intervalId = null;
    this.lastSummaryAt = new Date();
    this.startTime = new Date();
    this.summaryFilePath = null;
  }

  getIntervalMs() {
    const minutes = Number(ConfigManager.appConfig.systemSummaryIntervalMinutes);
    return (Number.isFinite(minutes) && minutes > 0 ? minutes : 5) * 60 * 1000;
  }

  start(applicationStartTime = new Date()) {
    if (this.intervalId) return;
    this.startTime = new Date(applicationStartTime);
    this.lastSummaryAt = new Date();
    const config = ConfigManager.appConfig || {};
    const logDirectory = path.resolve(__dirname, '../../../', config.logDirectory || 'logs');
    fs.mkdirSync(logDirectory, { recursive: true });
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    let summaryName = `${stamp} TeleAutoSystemSummary.log`;
    if (fs.existsSync(path.join(logDirectory, summaryName))) {
      const withSeconds = `${stamp}-${String(now.getSeconds()).padStart(2, '0')} TeleAutoSystemSummary.log`;
      summaryName = withSeconds;
      let suffix = 2;
      while (fs.existsSync(path.join(logDirectory, summaryName))) {
        summaryName = `${stamp}-${String(now.getSeconds()).padStart(2, '0')}-${suffix++} TeleAutoSystemSummary.log`;
      }
    }
    this.summaryFilePath = path.join(logDirectory, summaryName);
    console.info(`[SystemSummary] Started | update interval: ${this.getIntervalMs() / 60000} minute(s) | file=${path.basename(this.summaryFilePath)}.`);
    this.run();
    this.intervalId = setInterval(() => this.run(), this.getIntervalMs());
  }

  stop() {
    if (this.intervalId) clearInterval(this.intervalId);
    this.intervalId = null;
    console.info('[SystemSummary] Stopped.');
  }

  async _count(model, filter) {
    return model.countDocuments(filter);
  }


  async buildSummary(now = new Date()) {
    const since = this.lastSummaryAt;
    const [conversion, broadcast, deletion, mediaCompleted, mediaFailed, newLinks,
      conversionCompleted, conversionFailed, broadcastCompleted, broadcastFailed] = await Promise.all([
      Promise.all([
        this._count(ConversionBatch, { status: 'CREATED' }).then((created) => ({ created })),
        this._count(ConversionBatch, { status: 'SENT' }).then((sent) => ({ sent })),
        this._count(ConversionBatch, { status: 'COMPLETED' }).then((completed) => ({ completed })),
        this._count(ConversionBatch, { status: 'FAILED_TO_SEND' }).then((failedToSend) => ({ failedToSend })),
        this._count(ConversionBatch, { status: 'FAILED_TO_PARSE' }).then((failedToParse) => ({ failedToParse })),
      ]).then((parts) => Object.assign({}, ...parts)),
      Promise.all([
        this._count(BroadcastTask, { status: 'QUEUED' }).then((queued) => ({ queued })),
        this._count(BroadcastTask, { status: 'PROCESSING' }).then((processing) => ({ processing })),
        this._count(BroadcastTask, { status: 'COMPLETED' }).then((completed) => ({ completed })),
        this._count(BroadcastTask, { status: 'FAILED' }).then((failed) => ({ failed })),
      ]).then((parts) => Object.assign({}, ...parts)),
      Promise.all([
        this._count(DeletionTask, { status: 'PENDING' }).then((pending) => ({ pending })),
        this._count(DeletionTask, { status: 'COMPLETED' }).then((completed) => ({ completed })),
        this._count(DeletionTask, { status: 'FAILED' }).then((failed) => ({ failed })),
      ]).then((parts) => Object.assign({}, ...parts)),
      this._count(Link, { mediaStatus: 'COMPLETED', mediaDownloadCompletedAt: { $gte: since } }),
      this._count(Link, { mediaStatus: 'FAILED', updatedAt: { $gte: since } }),
      this._count(Link, { createdAt: { $gte: since } }),
      this._count(ConversionBatch, { status: 'COMPLETED', completedAt: { $gte: since } }),
      this._count(ConversionBatch, { status: { $in: ['FAILED_TO_SEND', 'FAILED_TO_PARSE'] }, updatedAt: { $gte: since } }),
      this._count(BroadcastTask, { status: 'COMPLETED', completedAt: { $gte: since } }),
      this._count(BroadcastTask, { status: 'FAILED', updatedAt: { $gte: since } }),
    ]);

    const [mediaPending, mediaProcessing, mediaTotalCompleted, mediaTotalFailed] = await Promise.all([
      this._count(Link, { mediaStatus: 'PENDING' }),
      this._count(Link, { mediaStatus: 'PROCESSING' }),
      this._count(Link, { mediaStatus: 'COMPLETED' }),
      this._count(Link, { mediaStatus: 'FAILED' }),
    ]);

    const enabledAccounts = ConfigManager.getEnabledAccounts().length;
    const connectedAccounts = ClientManager.clients.size;
    const activeDownloads = MediaDownloader.activeDownloads.size;
    const memoryMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
    const uptimeSeconds = Math.floor(process.uptime());
    const floodWaitEvents = TelegramRateLimitManager.consumeRecentEventCount();

    return {
      now,
      since,
      accounts: { enabled: enabledAccounts, connected: connectedAccounts, disconnected: Math.max(0, enabledAccounts - connectedAccounts) },
      media: { pending: mediaPending, processing: mediaProcessing, completed: mediaTotalCompleted, failed: mediaTotalFailed, active: activeDownloads, concurrency: MediaDownloader.getConcurrency(), completedRecently: mediaCompleted, failedRecently: mediaFailed },
      conversion: { ...conversion, completedRecently: conversionCompleted, failedRecently: conversionFailed },
      broadcast: { ...broadcast, completedRecently: broadcastCompleted, failedRecently: broadcastFailed },
      deletion,
      floodWaitEvents,
      system: { memoryMb, uptimeSeconds, lastError: Logger.getLastError() },
      workers: {
        media: Boolean(MediaDownloader.intervalId),
        conversion: Boolean(BatchBuilder.intervalId),
        taskCreator: Boolean(BroadcastTaskCreator.intervalId),
        broadcast: Boolean(BroadcastWorker.intervalId),
        deletion: Boolean(DeletionWorker.intervalId),
        cleanup: Boolean(MediaCleanupWorker.intervalId),
      },
      newLinks,
    };
  }

  async run() {
    try {
      const summary = await this.buildSummary();
      const runningMinutes = Math.max(0, Math.floor((summary.now - this.startTime) / 60000));
      const formatTime = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}-${String(date.getMinutes()).padStart(2, '0')}-${String(date.getSeconds()).padStart(2, '0')}`;
      const lines = [
        '',
        '================ TELEAUTO SYSTEM SUMMARY ================',
        `StartTime: ${formatTime(this.startTime)} | CurrentTime: ${formatTime(summary.now)} | Running: ${runningMinutes} minute(s)`,
        `ACCOUNTS     Connected ${summary.accounts.connected}/${summary.accounts.enabled} | Disconnected ${summary.accounts.disconnected}`,
        `WORKERS      MediaDownload ${summary.workers.media ? 'RUNNING' : 'STOPPED'} | Conversion ${summary.workers.conversion ? 'RUNNING' : 'STOPPED'} | TaskCreator ${summary.workers.taskCreator ? 'RUNNING' : 'STOPPED'} | Broadcast ${summary.workers.broadcast ? 'RUNNING' : 'STOPPED'} | Deletion ${summary.workers.deletion ? 'RUNNING' : 'STOPPED'} | Cleanup ${summary.workers.cleanup ? 'RUNNING' : 'STOPPED'}` ,
        `MEDIA DOWNLOAD Pending ${summary.media.pending} | Processing ${summary.media.processing} | Active ${summary.media.active}/${summary.media.concurrency} | Completed ${summary.media.completed} | Failed ${summary.media.failed}`,  
        `MEDIA DOWNLOAD (since previous summary) Completed +${summary.media.completedRecently} | Failed +${summary.media.failedRecently}`, 
        `MONITORING   New links recorded since previous summary: ${summary.newLinks}`, 
        `CONVERSION   Created ${summary.conversion.created} | Sent ${summary.conversion.sent} | Completed ${summary.conversion.completed} | Failed ${summary.conversion.failedToSend + summary.conversion.failedToParse}`,
        `CONVERSION (since previous summary) Completed +${summary.conversion.completedRecently} | Failed +${summary.conversion.failedRecently}`, 
        `BROADCAST    Queued ${summary.broadcast.queued} | Processing ${summary.broadcast.processing} | Completed ${summary.broadcast.completed} | Failed ${summary.broadcast.failed}`,
        `BROADCAST (since previous summary) Completed +${summary.broadcast.completedRecently} | Failed +${summary.broadcast.failedRecently}`, 
        `DELETION     Pending ${summary.deletion.pending} | Completed ${summary.deletion.completed} | Failed ${summary.deletion.failed}`,
        `TELEGRAM API FloodWait events since previous summary: ${summary.floodWaitEvents}`, 
        `SYSTEM       RSS ${summary.system.memoryMb} MB | Uptime ${Math.floor(summary.system.uptimeSeconds / 3600)}h ${Math.floor((summary.system.uptimeSeconds % 3600) / 60)}m ${summary.system.uptimeSeconds % 60}s`,
        `LAST ERROR   ${summary.system.lastError ? `${formatTime(summary.system.lastError.at)} | ${summary.system.lastError.message.slice(0, 240)}` : 'None recorded'}`, 
        '==========================================================',
      ];
      const summaryText = lines.join('\n') + '\n';
      const overwrite = ConfigManager.appConfig.overwriteSummaryLogs !== false;
      fs.writeFileSync(this.summaryFilePath, summaryText, { encoding: 'utf8', flag: overwrite ? 'w' : 'a' });
      console.info(`[SystemSummary] Updated ${path.basename(this.summaryFilePath)} (${overwrite ? 'overwritten' : 'appended'}).`);
      this.lastSummaryAt = summary.now;
    } catch (error) {
      console.error('[SystemSummary] Failed to generate summary:', error.stack || error.message);
    }
  }
}

module.exports = new SystemSummaryWorker();
