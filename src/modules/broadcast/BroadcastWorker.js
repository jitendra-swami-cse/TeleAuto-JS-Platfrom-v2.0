const Link = require('../../models/Link');
const BroadcastTask = require('../../models/BroadcastTask');
const ConfigManager = require('../../core/config/ConfigManager');
const ClientManager = require('../../core/telegram/ClientManager');
const MediaDownloader = require('../media/MediaDownloader');
const DeletionTask = require('../../models/DeletionTask');
const { getFloodWaitSeconds, getSafeErrorMessage } = require('../../core/telegram/TelegramErrorUtils');
const TelegramRateLimitManager = require('../../core/telegram/TelegramRateLimitManager');
const BroadcastRulesChecker = require('./BroadcastRulesChecker');
const Logger = require('../../core/logging/Logger');

class BroadcastWorker {
  constructor() {
    this.intervalId = null;
    this.isRunning = false;
    this.startedAt = null;
  }

  start() {
    if (this.intervalId) return;
    const intervalMs = (ConfigManager.appConfig.pollInterval || 15) * 1000;
    this.startedAt = new Date();
    this.intervalId = setInterval(() => this.run(), intervalMs);
    console.log(`[BroadcastWorker] Started polling for QUEUED tasks every ${intervalMs / 1000} seconds.`);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  async run() {
    if (this.isRunning) return;
    this.isRunning = true;
    try {
      await this.processTasks();
    } catch (error) {
      console.error('[BroadcastWorker] Error:', getSafeErrorMessage(error));
    } finally {
      this.isRunning = false;
    }
  }

  _getMediaStatus(link) {
    if (link.mediaStatus) return link.mediaStatus;
    // Compatibility for records created before explicit mediaStatus existed.
    if (!link.mediaId || link.mediaId === 'noMedia' || link.mediaId.startsWith('download disabled')) return 'NOT_REQUIRED';
    if (link.mediaId === 'pending') return 'PENDING';
    if (link.mediaId === 'processing') return 'PROCESSING';
    if (link.mediaId.startsWith('error - ')) return 'FAILED';
    return 'COMPLETED';
  }

  _getMediaWaitTimeoutMs() {
    const configured = Number(ConfigManager.appConfig.broadcastMediaWaitTimeoutSeconds);
    const seconds = Number.isFinite(configured) && configured > 0 ? configured : 240;
    return seconds * 1000;
  }

  async _deferForMedia(task, link, reason) {
    const pollSeconds = Number(ConfigManager.appConfig.pollInterval) || 15;
    task.status = 'QUEUED';
    task.startedAt = null;
    task.scheduledAt = new Date(Date.now() + pollSeconds * 1000);
    await task.save();
    Logger.debug(`[BroadcastWorker] Waiting for media | task=${task._id} | link=${link._id} | status=${this._getMediaStatus(link)} | reason=${reason}.`);
  }

  async processTasks() {
    const tasks = await BroadcastTask.find({
      status: 'QUEUED',
      scheduledAt: { $lte: new Date() },
    }).limit(10);

    if (tasks.length === 0) return;

    const limitDeferrals = { global: 0, account: 0, destination: 0 };
    const otherDeferrals = { accountCooldown: 0, mediaWait: 0, floodWait: 0 };
    let earliestReleaseAt = null;
    for (const task of tasks) {
      const destChannels = ConfigManager.destinationChannels || [];
      const destConfig = destChannels.find((destination) => destination.telegramChannelId === task.destinationChannelId);
      const channelTitle = destConfig
        ? destConfig.title || destConfig.telegramChannelId
        : task.destinationChannelId;

      task.status = 'PROCESSING';
      task.startedAt = new Date();
      await task.save();

      try {
        const link = await Link.findById(task.linkId);
        if (!link) throw new Error(`Link ${task.linkId} not found`);

        const client = ClientManager.getClient(task.broadcasterAccountId);
        if (!client) throw new Error(`Client for account ${task.broadcasterAccountId} not found or disconnected`);

        const accountWaitSeconds = TelegramRateLimitManager.getRemainingSeconds(task.broadcasterAccountId);
        if (accountWaitSeconds > 0) {
          otherDeferrals.accountCooldown += 1;
          task.status = 'QUEUED';
          task.startedAt = null;
          task.scheduledAt = new Date(Date.now() + accountWaitSeconds * 1000);
          task.errorMessage = `Account FloodWait cooldown: ${accountWaitSeconds} seconds remaining`;
          await task.save();
          Logger.debug(`[BroadcastWorker] Account ${task.broadcasterAccountId} is cooling down; task ${task._id} deferred for ${accountWaitSeconds}s.`);
          continue;
        }

        const broadcastRule = await BroadcastRulesChecker.check(task);
        if (!broadcastRule.allowed) {
          task.status = 'QUEUED';
          task.startedAt = null;
          task.scheduledAt = broadcastRule.releaseAt;
          task.errorMessage = `Broadcast limit (${broadcastRule.scope}): ${broadcastRule.reason}`;
          await task.save();
          const scope = String(broadcastRule.scope || 'global').toLowerCase();
          if (scope === 'global') limitDeferrals.global += 1;
          else if (scope.startsWith('account')) limitDeferrals.account += 1;
          else if (scope.startsWith('destination')) limitDeferrals.destination += 1;
          if (!earliestReleaseAt || broadcastRule.releaseAt < earliestReleaseAt) earliestReleaseAt = broadcastRule.releaseAt;
          continue;
        }

        const urlToSend = link.convertedUrl;
        const messageText = `${urlToSend}\n\nHow to watch video @how_to_watch\nPlease Join our Backup Channel @kaliya`;
        const mediaStatus = this._getMediaStatus(link);
        let sentMessage;
        let sendTextOnly = false;

        if (mediaStatus === 'NOT_REQUIRED') {
          sendTextOnly = true;
        } else if (mediaStatus === 'PENDING') {
          otherDeferrals.mediaWait += 1;
          // Ensure the shared poller is alive, but do not start the media-wait
          // deadline until MediaDownloader actually claims this record.
          await ClientManager.startMediaDownloader();
          await this._deferForMedia(task, link, 'download has not started');
          continue;
        } else if (mediaStatus === 'PROCESSING') {
          otherDeferrals.mediaWait += 1;
          const startedAt = link.mediaDownloadStartedAt ? new Date(link.mediaDownloadStartedAt).getTime() : null;
          if (!startedAt || !Number.isFinite(startedAt)) {
            // Legacy or incomplete state: wait for downloader recovery; no deadline without a start time.
            await this._deferForMedia(task, link, 'download start time is not available');
            continue;
          }

          const elapsedMs = Date.now() - startedAt;
          if (elapsedMs < this._getMediaWaitTimeoutMs()) {
            await this._deferForMedia(task, link, 'download is still within its allowed wait window');
            continue;
          }

          // This deadline is anchored to mediaDownloadStartedAt, never to the
          // time the broadcast task first entered the queue.
          console.warn(
            `[BroadcastWorker] Media wait deadline reached | task=${task._id} | link=${link._id} | elapsedSeconds=${Math.floor(elapsedMs / 1000)}. Sending text-only; the download may still finish for other tasks.`,
          );
          sendTextOnly = true;
        } else if (mediaStatus === 'FAILED') {
          console.warn(`[BroadcastWorker] Media download failed for link ${link._id}. Sending text-only.`);
          sendTextOnly = true;
        } else if (mediaStatus === 'COMPLETED') {
          const localFilePath = MediaDownloader.getFilePath(link.mediaId);
          if (localFilePath) {
            console.log(`[BroadcastWorker] Sending media ${link.mediaId} to ${task.destinationChannelId}...`);
            sentMessage = await client.sendFile(task.destinationChannelId, {
              file: localFilePath,
              caption: messageText,
            });
          } else {
            console.warn(`[BroadcastWorker] Completed media file is missing for ${link.mediaId}. Sending text-only.`);
            sendTextOnly = true;
          }
        } else {
          throw new Error(`Unsupported media status '${mediaStatus}' for link ${link._id}`);
        }

        if (sendTextOnly) {
          sentMessage = await client.sendMessage(task.destinationChannelId, { message: messageText });
        }

        task.status = 'COMPLETED';
        task.completedAt = new Date();
        task.errorMessage = undefined;
        if (sentMessage && sentMessage.id) task.telegramMessageId = sentMessage.id;
        await task.save();

        if (
          sentMessage &&
          sentMessage.id &&
          destConfig &&
          destConfig.autoDeletionAfterHours &&
          typeof destConfig.autoDeletionAfterHours === 'number'
        ) {
          const deleteAfter = new Date(Date.now() + destConfig.autoDeletionAfterHours * 60 * 60 * 1000);
          await DeletionTask.create({
            linkId: task.linkId,
            broadcastTaskId: task._id,
            destinationChannelId: task.destinationChannelId,
            broadcasterAccountId: task.broadcasterAccountId,
            messageIdToDelete: sentMessage.id,
            deleteAfter,
            status: 'PENDING',
          });
          console.log(`[BroadcastWorker] Scheduled message ${sentMessage.id} in ${task.destinationChannelId} for auto-deletion at ${deleteAfter.toISOString()}.`);
        }

        await Link.findByIdAndUpdate(task.linkId, {
          $push: { broadcastedOnChannels: channelTitle },
          $pull: { broadcastingTaskCreatedForChannels: channelTitle },
        });
        console.log(`[BroadcastWorker] Broadcast task ${task._id} completed successfully.`);
      } catch (error) {
        const floodWaitSeconds = getFloodWaitSeconds(error);
        const safeError = getSafeErrorMessage(error);

        if (floodWaitSeconds) {
          otherDeferrals.floodWait += 1;
          TelegramRateLimitManager.deferAccount(task.broadcasterAccountId, floodWaitSeconds, 'broadcast');
          task.status = 'QUEUED';
          task.startedAt = null;
          task.scheduledAt = new Date(Date.now() + floodWaitSeconds * 1000);
          task.errorMessage = `Telegram FloodWait: retry scheduled after ${floodWaitSeconds} seconds`;
          await task.save();
          console.warn(
            `[BroadcastWorker] Telegram FloodWait | account=${task.broadcasterAccountId} | destination=${task.destinationChannelId} | waitSeconds=${floodWaitSeconds}. Task re-queued without an early retry.`,
          );
        } else {
          console.error(`[BroadcastWorker] Broadcast failed | task=${task._id} | error=${safeError}`);
          task.status = 'FAILED';
          task.errorMessage = safeError;
          task.completedAt = new Date();
          await task.save();

          await Link.findByIdAndUpdate(task.linkId, {
            $push: { broadcastingFailedOnChannels: channelTitle },
            $pull: { broadcastingTaskCreatedForChannels: channelTitle },
          });
        }
      }

      await this.checkLinkArchival(task.linkId);
    }

    const deferredCount = [
      ...Object.values(limitDeferrals),
      ...Object.values(otherDeferrals),
    ].reduce((sum, count) => sum + count, 0);

    if (deferredCount > 0) {
      const retryText = earliestReleaseAt
        ? `; earliest limit retry=${Logger.formatTimestamp(earliestReleaseAt)}`
        : '';
      Logger.info(
        `[BroadcastWorker] Deferred ${deferredCount} task(s) this cycle | ` +
        `limits=${Object.values(limitDeferrals).reduce((sum, count) => sum + count, 0)} ` +
        `(global=${limitDeferrals.global}, account=${limitDeferrals.account}, destination=${limitDeferrals.destination}) | ` +
        `account cooldown=${otherDeferrals.accountCooldown} | media wait=${otherDeferrals.mediaWait} | ` +
        `FloodWait=${otherDeferrals.floodWait}${retryText}.`,
      );
    }
  }

  async checkLinkArchival(linkId) {
    const allTasks = await BroadcastTask.find({ linkId });
    const isCompleted = allTasks.every((task) => task.status === 'COMPLETED' || task.status === 'FAILED');

    if (isCompleted && allTasks.length > 0) {
      const link = await Link.findById(linkId);
      if (link && link.broadcastStatus !== 'COMPLETED') {
        link.broadcastStatus = 'COMPLETED';
        await link.save();
        console.log(`[BroadcastWorker] Link ${link._id} is now archived (all broadcasts finished).`);
      }
    }
  }
}

module.exports = new BroadcastWorker();
