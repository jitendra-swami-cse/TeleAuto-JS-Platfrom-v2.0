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
    this.dashboardIntervalId = null;
    this.metricsIntervalId = null;
    this.summaryIntervalId = null;
    this.startTime = new Date();
    this.lastSummaryAt = new Date();
    this.summaryFilePath = null;
    this.cachedSummary = null;
    this.refreshPromise = null;
    this.intervalFloodWaitEvents = 0;
    this.dashboardEnabled = false;
  }

  getSummaryIntervalMs() {
    const minutes = Number(ConfigManager.appConfig.systemSummaryIntervalMinutes);
    return (Number.isFinite(minutes) && minutes > 0 ? minutes : 5) * 60 * 1000;
  }

  getDashboardRefreshMs() {
    const seconds = Number(ConfigManager.appConfig.systemSummaryDashboardRefreshSeconds);
    return (Number.isFinite(seconds) && seconds > 0 ? seconds : 1) * 1000;
  }

  getMetricsRefreshMs() {
    const seconds = Number(ConfigManager.appConfig.systemSummaryDataRefreshSeconds);
    return (Number.isFinite(seconds) && seconds > 0 ? seconds : 5) * 1000;
  }

  start(applicationStartTime = new Date()) {
    if (this.dashboardIntervalId) return;

    this.startTime = new Date(applicationStartTime);
    this.lastSummaryAt = new Date(applicationStartTime);
    this.intervalFloodWaitEvents = 0;

    const config = ConfigManager.appConfig || {};
    const logDirectory = path.resolve(__dirname, '../../../', config.logDirectory || 'logs');
    fs.mkdirSync(logDirectory, { recursive: true });

    const stamp = this._formatFileTimestamp(new Date());
    let summaryName = `${stamp} TeleAutoSystemSummary.log`;
    if (fs.existsSync(path.join(logDirectory, summaryName))) {
      let suffix = 2;
      summaryName = `${stamp}-${suffix}.log`;
      while (fs.existsSync(path.join(logDirectory, summaryName))) {
        summaryName = `${stamp}-${++suffix}.log`;
      }
    }
    this.summaryFilePath = path.join(logDirectory, summaryName);
    this.dashboardEnabled = Logger.enableTerminalDashboard();

    this.refreshMetrics()
      .then(() => {
        this.writeSummarySnapshot();
        this.renderDashboard();
      })
      .catch((error) => console.error('[SystemSummary] Initial metrics refresh failed:', error.message));

    this.dashboardIntervalId = setInterval(() => this.renderDashboard(), this.getDashboardRefreshMs());
    this.metricsIntervalId = setInterval(() => {
      this.refreshMetrics()
        .then(() => this.renderDashboard())
        .catch((error) => console.error('[SystemSummary] Metrics refresh failed:', error.message));
    }, this.getMetricsRefreshMs());

    this.summaryIntervalId = setInterval(async () => {
      try {
        await this.refreshMetrics();
        this.writeSummarySnapshot();
        this.renderDashboard();
      } catch (error) {
        console.error('[SystemSummary] Summary snapshot failed:', error.message);
      }
    }, this.getSummaryIntervalMs());

    console.info(
      `[SystemSummary] Dashboard started | refresh=${this.getDashboardRefreshMs() / 1000}s | ` +
      `metrics=${this.getMetricsRefreshMs() / 1000}s | summary=${this.getSummaryIntervalMs() / 60000} minute(s).`,
    );
  }

  stop() {
    if (this.dashboardIntervalId) clearInterval(this.dashboardIntervalId);
    if (this.metricsIntervalId) clearInterval(this.metricsIntervalId);
    if (this.summaryIntervalId) clearInterval(this.summaryIntervalId);

    this.dashboardIntervalId = null;
    this.metricsIntervalId = null;
    this.summaryIntervalId = null;

    if (this.dashboardEnabled) this.dashboardEnabled = false;
    Logger.disableTerminalDashboard();
    console.info('[SystemSummary] Dashboard stopped.');
  }

  async _count(model, filter) {
    return model.countDocuments(filter);
  }

  async buildSummary(now = new Date()) {
    const since = this.lastSummaryAt;
    const [conversionCreated, conversionSent, conversionCompleted, conversionFailedToSend,
      conversionFailedToParse, broadcastQueued, broadcastProcessing, broadcastCompleted,
      broadcastFailed, deletionPending, deletionCompleted, deletionFailed, mediaCompleted,
      mediaFailed, newLinks, conversionCompletedRecently, conversionFailedRecently,
      broadcastCompletedRecently, broadcastFailedRecently, mediaPending, mediaProcessing,
      mediaTotalCompleted, mediaTotalFailed, convertedLinks] = await Promise.all([
      this._count(ConversionBatch, { status: 'CREATED' }),
      this._count(ConversionBatch, { status: 'SENT' }),
      this._count(ConversionBatch, { status: 'COMPLETED' }),
      this._count(ConversionBatch, { status: 'FAILED_TO_SEND' }),
      this._count(ConversionBatch, { status: 'FAILED_TO_PARSE' }),
      this._count(BroadcastTask, { status: 'QUEUED' }),
      this._count(BroadcastTask, { status: 'PROCESSING' }),
      this._count(BroadcastTask, { status: 'COMPLETED' }),
      this._count(BroadcastTask, { status: 'FAILED' }),
      this._count(DeletionTask, { status: 'PENDING' }),
      this._count(DeletionTask, { status: 'COMPLETED' }),
      this._count(DeletionTask, { status: 'FAILED' }),
      this._count(Link, { mediaStatus: 'COMPLETED', mediaDownloadCompletedAt: { $gte: since } }),
      this._count(Link, { mediaStatus: 'FAILED', updatedAt: { $gte: since } }),
      this._count(Link, { createdAt: { $gte: since } }),
      this._count(ConversionBatch, { status: 'COMPLETED', completedAt: { $gte: since } }),
      this._count(ConversionBatch, { status: { $in: ['FAILED_TO_SEND', 'FAILED_TO_PARSE'] }, updatedAt: { $gte: since } }),
      this._count(BroadcastTask, { status: 'COMPLETED', completedAt: { $gte: since } }),
      this._count(BroadcastTask, { status: 'FAILED', updatedAt: { $gte: since } }),
      this._count(Link, { mediaStatus: 'PENDING' }),
      this._count(Link, { mediaStatus: 'PROCESSING' }),
      this._count(Link, { mediaStatus: 'COMPLETED' }),
      this._count(Link, { mediaStatus: 'FAILED' }),
      this._count(Link, { conversionStatus: 'COMPLETED' }),
    ]);

    const enabledAccounts = ConfigManager.getEnabledAccounts().length;
    const connectedAccounts = ClientManager.clients.size;
    const memoryMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);

    return {
      now,
      since,
      accounts: {
        enabled: enabledAccounts,
        connected: connectedAccounts,
        disconnected: Math.max(0, enabledAccounts - connectedAccounts),
      },
      media: {
        pending: mediaPending,
        processing: mediaProcessing,
        completed: mediaTotalCompleted,
        failed: mediaTotalFailed,
        active: MediaDownloader.activeDownloads.size,
        concurrency: MediaDownloader.getConcurrency(),
        completedRecently: mediaCompleted,
        failedRecently: mediaFailed,
      },
      conversion: {
        created: conversionCreated,
        sent: conversionSent,
        completed: conversionCompleted,
        failedToSend: conversionFailedToSend,
        failedToParse: conversionFailedToParse,
        convertedLinks,
        completedRecently: conversionCompletedRecently,
        failedRecently: conversionFailedRecently,
      },
      broadcast: {
        queued: broadcastQueued,
        processing: broadcastProcessing,
        completed: broadcastCompleted,
        failed: broadcastFailed,
        completedRecently: broadcastCompletedRecently,
        failedRecently: broadcastFailedRecently,
      },
      deletion: {
        pending: deletionPending,
        completed: deletionCompleted,
        failed: deletionFailed,
      },
      system: {
        memoryMb,
        uptimeSeconds: Math.floor(process.uptime()),
        lastError: Logger.getLastError(),
      },
      newLinks,
      workers: {},
    };
  }

  async refreshMetrics() {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      const summary = await this.buildSummary(new Date());
      this.intervalFloodWaitEvents += TelegramRateLimitManager.consumeRecentEventCount();
      summary.floodWaitEvents = this.intervalFloodWaitEvents;
      this.cachedSummary = summary;
      return summary;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  writeSummarySnapshot() {
    if (!this.cachedSummary || !this.summaryFilePath) return;

    const summary = this.cachedSummary;
    const now = new Date();
    const lines = [
      '================ TELEAUTO SYSTEM SUMMARY ================',
      `Started at: ${Logger.formatTimestamp(this.startTime)} | Current time: ${Logger.formatTimestamp(now)} | Interval: ${this.getSummaryIntervalMs() / 60000} minute(s)`,
      `SYSTEM RSS ${summary.system.memoryMb} MB | Uptime ${this._formatDuration(Math.floor(process.uptime()))}`,
      `ACCOUNTS Connected ${summary.accounts.connected}/${summary.accounts.enabled} | Disconnected ${summary.accounts.disconnected}`,
      'WORKERS -----',
      ...this._getWorkerLines(now),
      '',
      'Status -----',
      `Media download Pending - ${summary.media.pending} | Processing - ${summary.media.processing} | Active - ${summary.media.active}/${summary.media.concurrency} | Completed ${summary.media.completed} | Failed ${summary.media.failed}`,
      `MONITORING New links recorded in interval: ${summary.newLinks}`,
      `CONVERSION Converted ${summary.conversion.convertedLinks} | Sent ${summary.conversion.sent} | Completed ${summary.conversion.completed} | Failed ${summary.conversion.failedToSend + summary.conversion.failedToParse}`,
      `BROADCAST Queued ${summary.broadcast.queued} | Processing ${summary.broadcast.processing} | Completed ${summary.broadcast.completed} | Failed ${summary.broadcast.failed}`,
      `DELETION Pending ${summary.deletion.pending} | Completed ${summary.deletion.completed} | Failed ${summary.deletion.failed}`,
      `TELEGRAM API FloodWait events in interval: ${summary.floodWaitEvents}`,
      `LAST ERROR ${this._formatLastError(Logger.getLastError())}`,
      '==========================================================',
      '',
    ];

    const overwrite = ConfigManager.appConfig.overwriteSummaryLogs !== false;
    fs.writeFileSync(this.summaryFilePath, lines.join('\n'), {
      encoding: 'utf8',
      flag: overwrite ? 'w' : 'a',
    });

    this.lastSummaryAt = new Date();
    this.intervalFloodWaitEvents = 0;
    this.cachedSummary.floodWaitEvents = 0;
  }

  _getWorkerLines(now) {
    return [
      this._formatPollingWorker('MediaDownloader', MediaDownloader, now, { mediaDownloader: true }),
      this._formatPollingWorker('LinkConverter', BatchBuilder, now),
      this._formatPollingWorker('TaskCreator', BroadcastTaskCreator, now),
      this._formatPollingWorker('BroadcastWorker', BroadcastWorker, now),
      this._formatScheduledWorker('Deletion', DeletionWorker, now),
      this._formatScheduledWorker('Cleanup', MediaCleanupWorker, now),
    ];
  }

  _formatPollingWorker(label, worker, now, options = {}) {
    if (options.mediaDownloader) {
      if (worker.intervalId || worker.activeDownloads.size > 0) {
        const startedAt = worker.startedAt || now;
        return `${label} - RUNNING for ${this._formatDuration(this._elapsedSeconds(startedAt, now))}`;
      }

      const stoppedAt = worker.stoppedAt;
      const stoppedFor = stoppedAt ? ` for ${this._formatDuration(this._elapsedSeconds(stoppedAt, now))}` : '';
      return `${label} - STOPPED${stoppedFor} (starts when pending media is queued)`;
    }

    if (worker.isRunning) {
      const runStartedAt = worker.lastRunAt || worker.startedAt || now;
      return `${label} - RUNNING for ${this._formatDuration(this._elapsedSeconds(runStartedAt, now))}`;
    }

    if (worker.intervalId) {
      const startedAt = worker.startedAt || now;
      return `${label} - RUNNING for ${this._formatDuration(this._elapsedSeconds(startedAt, now))}`;
    }

    return `${label} - STOPPED`;
  }

  _formatScheduledWorker(label, worker, now) {
    if (worker.isRunning) {
      const startedAt = worker.lastRunAt || now;
      return `${label} - RUNNING for ${this._formatDuration(this._elapsedSeconds(startedAt, now))}`;
    }

    if (!worker.intervalId) return `${label} - STOPPED`;

    const idleSince = worker.lastRunAt || worker.startedAt || now;
    const nextRunAt = worker.nextRunAt ? new Date(worker.nextRunAt) : null;
    const nextRunText = nextRunAt
      ? `; next run in ${this._formatDuration(Math.max(0, Math.ceil((nextRunAt.getTime() - now.getTime()) / 1000)))}`
      : '';

    return `${label} - IDLE for ${this._formatDuration(this._elapsedSeconds(idleSince, now))}${nextRunText}`;
  }

  _elapsedSeconds(from, to) {
    const timestamp = from ? new Date(from).getTime() : to.getTime();
    if (!Number.isFinite(timestamp)) return 0;
    return Math.max(0, Math.floor((to.getTime() - timestamp) / 1000));
  }

  _formatDuration(totalSeconds) {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;

    if (hours > 0) return `${hours} hours ${minutes} minutes ${remainder} seconds`;
    if (minutes > 0) return `${minutes} minutes ${remainder} seconds`;
    return `${remainder} seconds`;
  }

  _formatLastError(lastError) {
    if (!lastError) return 'None recorded';
    return `${Logger.formatTimestamp(lastError.at)} | ${String(lastError.message).slice(0, 180)}`;
  }

  _formatFileTimestamp(date) {
    const [time, day] = Logger.formatTimestamp(date).split(' ');
    return `${day} ${time.replace(/:/g, '-')}`;
  }

  renderDashboard() {
    if (!this.dashboardEnabled || !this.cachedSummary) return;

    const summary = this.cachedSummary;
    const now = new Date();
    const memoryMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
    const lastError = Logger.getLastError();
    const recentLogs = Logger.getRecentLogLines(5);
    const lines = [
      '================ TELEAUTO SYSTEM SUMMARY ================',
      `Started at: ${Logger.formatTimestamp(this.startTime)} | Current time: ${Logger.formatTimestamp(now)} | Interval: ${this.getSummaryIntervalMs() / 60000} minute(s)`,
      `SYSTEM RSS ${memoryMb} MB | Uptime ${this._formatDuration(Math.floor(process.uptime()))}`,
      `ACCOUNTS Connected ${summary.accounts.connected}/${summary.accounts.enabled} | Disconnected ${summary.accounts.disconnected}`,
      '',
      'WORKERS ----->',
      ...this._getWorkerLines(now),
      '',
      'Status ----->',
      `Media download Pending - ${summary.media.pending} | Processing - ${summary.media.processing} | Active - ${summary.media.active}/${summary.media.concurrency} | Completed ${summary.media.completed} | Failed ${summary.media.failed}`,
      `MONITORING New links recorded in interval: ${summary.newLinks}`,
      `CONVERSION Converted ${summary.conversion.convertedLinks} | Sent ${summary.conversion.sent} | Completed ${summary.conversion.completed} | Failed ${summary.conversion.failedToSend + summary.conversion.failedToParse}`,
      `BROADCAST Queued ${summary.broadcast.queued} | Processing ${summary.broadcast.processing} | Completed ${summary.broadcast.completed} | Failed ${summary.broadcast.failed}`,
      `DELETION Pending ${summary.deletion.pending} | Completed ${summary.deletion.completed} | Failed ${summary.deletion.failed}`,
      `TELEGRAM API FloodWait events in interval: ${summary.floodWaitEvents}`,
      `LAST ERROR ${this._formatLastError(lastError)}`,
      '',
      '-=-=-=- last 5 lines of dev logs -=-=-=-=-',
      ...(recentLogs.length > 0 ? recentLogs : ['No recent log entries.']),
      '-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-',
      '==========================================================',
    ];

    const terminalWidth = Math.max(60, process.stdout.columns || 120);
    const terminalHeight = Math.max(15, process.stdout.rows || 40);
    const visibleLines = lines.slice(0, terminalHeight - 1).map((line) => line.length > terminalWidth - 1
      ? `${line.slice(0, terminalWidth - 4)}...`
      : line);

    process.stdout.write(`\x1b[H\x1b[2J${visibleLines.join('\n')}\n`);
  }
}

module.exports = new SystemSummaryWorker();
