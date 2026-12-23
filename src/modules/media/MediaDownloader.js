const fs = require('fs');
const path = require('path');
const Link = require('../../models/Link');
const ConfigManager = require('../../core/config/ConfigManager');
const { getFloodWaitSeconds, getSafeErrorMessage } = require('../../core/telegram/TelegramErrorUtils');
const TelegramRateLimitManager = require('../../core/telegram/TelegramRateLimitManager');

const MEDIA_DIR = path.join(__dirname, '..', '..', '..', 'data', 'media');
const LEGACY_PENDING = 'pending';
const LEGACY_PROCESSING = 'processing';

function getMessageDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value > 1e12 ? value : value * 1000);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function pad(value, size = 2) {
  return String(value).padStart(size, '0');
}

function buildMediaId(messageDate, sourceChannelId, telegramMessageId) {
  const date = getMessageDate(messageDate);
  const timestamp = `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;
  // Telegram message IDs are unique within a channel, not across channels.
  // Include the channel ID so simultaneous messages from different channels
  // cannot overwrite one another in the shared media directory.
  const channelToken = String(sourceChannelId).replace(/^-100/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${timestamp}-${channelToken}-${telegramMessageId}-001`;
}

function getGroupFilter(link) {
  return {
    sourceChannelId: link.sourceChannelId,
    telegramMessageId: link.telegramMessageId,
  };
}

class MediaDownloader {
  constructor() {
    this.intervalId = null;
    this.startedAt = null;
    this.stoppedAt = null;
    this.isPolling = false;
    this.initialized = false;
    this.initializationPromise = null;
    this.activeDownloads = new Map();
    this.stopping = false;

    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }

  getConcurrency() {
    const configured = Number(ConfigManager.appConfig.mediaDownloadConcurrency);
    return Number.isFinite(configured) && configured >= 1 ? Math.floor(configured) : 1;
  }

  getPollIntervalMs() {
    const configured = Number(ConfigManager.appConfig.mediaDownloadPollIntervalSeconds);
    const seconds = Number.isFinite(configured) && configured > 0 ? configured : 5;
    return seconds * 1000;
  }

  getMaxAttempts() {
    const configured = Number(ConfigManager.appConfig.mediaMaxAttempts);
    return Number.isFinite(configured) && configured >= 1 ? Math.floor(configured) : 2;
  }

  getProcessingTimeoutMs() {
    const configured = Number(ConfigManager.appConfig.mediaProcessingTimeoutSeconds);
    const seconds = Number.isFinite(configured) && configured > 0 ? configured : 900;
    return seconds * 1000;
  }

  getRetryDelayMs(attempt) {
    const configured = Number(ConfigManager.appConfig.mediaRetryDelaySeconds);
    const baseSeconds = Number.isFinite(configured) && configured > 0 ? configured : 15;
    return baseSeconds * Math.max(1, attempt) * 1000;
  }

  async initialize() {
    if (this.initialized) return;
    if (this.initializationPromise) return this.initializationPromise;

    this.initializationPromise = (async () => {
      await this.migrateLegacyMediaStatuses();
      // Any PROCESSING record present when this process initializes belongs to
      // an interrupted previous run; no download from that process can survive.
      await this.recoverProcessingRecords({ startup: true });
      this.initialized = true;
    })();

    try {
      await this.initializationPromise;
    } catch (error) {
      this.initializationPromise = null;
      throw error;
    }
  }

  async migrateLegacyMediaStatuses() {
    const missingStatus = { mediaStatus: { $exists: false } };

    await Link.updateMany(
      { ...missingStatus, mediaId: LEGACY_PENDING },
      { $set: { mediaStatus: 'PENDING', mediaDownloadAttempts: 0 } },
    );
    await Link.updateMany(
      { ...missingStatus, mediaId: LEGACY_PROCESSING },
      { $set: { mediaStatus: 'PROCESSING', mediaDownloadAttempts: 0 } },
    );
    await Link.updateMany(
      { ...missingStatus, mediaId: 'noMedia' },
      { $set: { mediaStatus: 'NOT_REQUIRED', mediaDownloadAttempts: 0 } },
    );
    await Link.updateMany(
      { ...missingStatus, mediaId: /^download disabled/ },
      { $set: { mediaStatus: 'NOT_REQUIRED', mediaDownloadAttempts: 0 } },
    );
    await Link.updateMany(
      { ...missingStatus, mediaId: /^error - / },
      { $set: { mediaStatus: 'FAILED', mediaDownloadAttempts: 0 } },
    );
    await Link.updateMany(
      {
        ...missingStatus,
        mediaId: { $exists: true, $nin: ['noMedia', LEGACY_PENDING, LEGACY_PROCESSING], $not: /^(error - |download disabled)/ },
      },
      { $set: { mediaStatus: 'COMPLETED', mediaDownloadAttempts: 0 } },
    );

    // A small number of historical records may have no mediaId at all.
    await Link.updateMany(
      { mediaStatus: { $exists: false }, mediaId: { $exists: false } },
      { $set: { mediaStatus: 'NOT_REQUIRED', mediaDownloadAttempts: 0 } },
    );
  }

  async startIfPending() {
    await this.initialize();
    if (this.intervalId) return true;

    const pendingCount = await Link.countDocuments({ mediaStatus: 'PENDING' });
    if (pendingCount === 0) {
      console.log('[MediaDownloader] No pending media records. Poller will remain stopped.');
      return false;
    }

    this.start();
    return true;
  }

  start() {
    if (this.intervalId) return;
    this.startedAt = new Date();
    this.stoppedAt = null;
    this.stopping = false;
    const intervalMs = this.getPollIntervalMs();
    console.log(
      `[MediaDownloader] Polling started every ${intervalMs / 1000}s | global concurrency: ${this.getConcurrency()}.`,
    );
    this.intervalId = setInterval(() => this._runCycle(), intervalMs);
    this._runCycle();
  }

  async stop({ waitForActive = false } = {}) {
    this.stopping = true;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.stoppedAt = new Date();
      console.log('[MediaDownloader] Polling stopped.');
    }

    if (waitForActive) {
      const configuredWait = Number(ConfigManager.appConfig.mediaShutdownWaitTimeoutSeconds);
      const maxWaitMs = (Number.isFinite(configuredWait) && configuredWait > 0 ? configuredWait : 30) * 1000;
      const deadline = Date.now() + maxWaitMs;

      // Let an in-progress scheduling cycle finish claiming (or releasing) its
      // current record before taking the active-download snapshot.
      while (this.isPolling && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      if (this.activeDownloads.size > 0) {
        console.log(`[MediaDownloader] Waiting up to ${Math.ceil(Math.max(0, deadline - Date.now()) / 1000)}s for ${this.activeDownloads.size} active download(s)...`);
        const activeWork = Promise.allSettled([...this.activeDownloads.values()]);
        const remainingMs = Math.max(0, deadline - Date.now());
        if (remainingMs > 0) {
          let timeoutId;
          await Promise.race([
            activeWork,
            new Promise((resolve) => { timeoutId = setTimeout(resolve, remainingMs); }),
          ]);
          clearTimeout(timeoutId);
        }
        if (this.activeDownloads.size > 0) {
          console.warn('[MediaDownloader] Shutdown wait limit reached. Remaining PROCESSING records will be recovered on the next startup.');
        }
      }
    }
  }

  async _runCycle() {
    if (this.isPolling || this.stopping || !this.intervalId) return;
    this.isPolling = true;

    try {
      await this.recoverProcessingRecords({ startup: false });

      while (!this.stopping && this.activeDownloads.size < this.getConcurrency()) {
        const claimedLink = await this._claimNextPendingLink();
        if (!claimedLink) break;

        const groupKey = `${claimedLink.sourceChannelId}:${claimedLink.telegramMessageId}`;
        if (this.activeDownloads.has(groupKey)) continue;

        const downloadPromise = this._downloadGroup(claimedLink)
          .catch((error) => {
            console.error('[MediaDownloader] Unhandled download worker error:', getSafeErrorMessage(error));
          })
          .finally(() => {
            this.activeDownloads.delete(groupKey);
            // The next timer tick will fill the newly available global slot.
          });

        this.activeDownloads.set(groupKey, downloadPromise);
      }

      const pendingCount = await Link.countDocuments({ mediaStatus: 'PENDING' });
      const processingCount = await Link.countDocuments({ mediaStatus: 'PROCESSING' });
      if (pendingCount === 0 && processingCount === 0 && this.activeDownloads.size === 0) {
        const ClientManager = require('../../core/telegram/ClientManager');
        await this.stop();
        ClientManager.isMediaDownloader = 'stopped';
        console.log('[MediaDownloader] Queue is empty. Poller stopped.');
      }
    } catch (error) {
      console.error('[MediaDownloader] Polling cycle failed:', getSafeErrorMessage(error));
    } finally {
      this.isPolling = false;
    }
  }

  async _claimNextPendingLink() {
    const now = new Date();
    const candidates = await Link.find({
      mediaStatus: 'PENDING',
      $or: [
        { mediaDownloadNextAttemptAt: { $exists: false } },
        { mediaDownloadNextAttemptAt: null },
        { mediaDownloadNextAttemptAt: { $lte: now } },
      ],
    }).sort({ createdAt: 1 }).limit(100).lean();

    // Do not start another request on an account while any worker is honoring
    // a FloodWait cooldown for that same account.
    const candidate = candidates.find((link) => {
      const groupKey = `${link.sourceChannelId}:${link.telegramMessageId}`;
      if (this.activeDownloads.has(groupKey)) return false;
      const accountId = this._getAccountIdForLink(link);
      return TelegramRateLimitManager.getRemainingSeconds(accountId) === 0;
    });
    if (!candidate) return null;

    const startedAt = new Date();
    const claimed = await Link.findOneAndUpdate(
      { _id: candidate._id, mediaStatus: 'PENDING' },
      {
        $set: {
          mediaStatus: 'PROCESSING',
          mediaId: LEGACY_PROCESSING,
          mediaDownloadStartedAt: startedAt,
          mediaDownloadCompletedAt: null,
          mediaDownloadNextAttemptAt: null,
          mediaDownloadError: null,
        },
        $inc: { mediaDownloadAttempts: 1 },
      },
      { new: true },
    );

    if (!claimed) return null;

    // All links extracted from the same Telegram message share one media file.
    // The scheduler is single-process and guarded, so this group update occurs
    // before another slot can claim a sibling link from the same message.
    await Link.updateMany(
      {
        ...getGroupFilter(claimed),
        _id: { $ne: claimed._id },
        mediaStatus: 'PENDING',
      },
      {
        $set: {
          mediaStatus: 'PROCESSING',
          mediaId: LEGACY_PROCESSING,
          mediaDownloadStartedAt: startedAt,
          mediaDownloadCompletedAt: null,
          mediaDownloadNextAttemptAt: null,
          mediaDownloadError: null,
        },
        $inc: { mediaDownloadAttempts: 1 },
      },
    );

    if (this.stopping) {
      await Link.updateMany(
        { ...getGroupFilter(claimed), mediaStatus: 'PROCESSING' },
        {
          $set: {
            mediaStatus: 'PENDING',
            mediaId: LEGACY_PENDING,
            mediaDownloadStartedAt: null,
            mediaDownloadNextAttemptAt: null,
          },
          $inc: { mediaDownloadAttempts: -1 },
        },
      );
      return null;
    }

    return claimed;
  }

  async recoverProcessingRecords({ startup = false } = {}) {
    const staleBefore = new Date(Date.now() - this.getProcessingTimeoutMs());
    const filter = startup
      ? { mediaStatus: 'PROCESSING' }
      : {
          mediaStatus: 'PROCESSING',
          $or: [
            { mediaDownloadStartedAt: { $lte: staleBefore } },
            { mediaDownloadStartedAt: { $exists: false } },
            { mediaDownloadStartedAt: null },
          ],
        };

    const stuckLinks = await Link.find(filter)
      .select('sourceChannelId telegramMessageId mediaDownloadAttempts')
      .lean();
    if (stuckLinks.length === 0) return 0;

    const groups = new Map();
    for (const link of stuckLinks) {
      const key = `${link.sourceChannelId}:${link.telegramMessageId}`;
      const existing = groups.get(key) || { link, attempts: 0 };
      existing.attempts = Math.max(existing.attempts, Number(link.mediaDownloadAttempts) || 0);
      groups.set(key, existing);
    }

    let recovered = 0;
    for (const { link, attempts } of groups.values()) {
      const activeKey = `${link.sourceChannelId}:${link.telegramMessageId}`;
      if (!startup && this.activeDownloads.has(activeKey)) continue;

      const canRetry = attempts < this.getMaxAttempts();
      const errorMessage = startup
        ? 'Recovered interrupted download after application restart'
        : 'Recovered stale download that exceeded processing timeout';
      await Link.updateMany(
        { ...getGroupFilter(link), mediaStatus: 'PROCESSING' },
        {
          $set: {
            mediaStatus: canRetry ? 'PENDING' : 'FAILED',
            mediaId: canRetry ? LEGACY_PENDING : `error - ${errorMessage}`,
            mediaDownloadStartedAt: null,
            mediaDownloadCompletedAt: null,
            mediaDownloadNextAttemptAt: canRetry ? new Date() : null,
            mediaDownloadError: errorMessage,
          },
        },
      );
      recovered++;
      console.warn(
        `[MediaDownloader] ${canRetry ? 'Re-queued' : 'Marked failed'} interrupted media | channel=${link.sourceChannelId} | message=${link.telegramMessageId} | attempts=${attempts}.`,
      );
    }

    return recovered;
  }

  _getAccountIdForLink(link) {
    const channelConfig = (ConfigManager.sourceChannels || []).find(
      (channel) => channel.telegramChannelId === link.sourceChannelId,
    );
    const ClientManager = require('../../core/telegram/ClientManager');
    if (channelConfig && channelConfig.ownerAccountId && ClientManager.getClient(channelConfig.ownerAccountId)) {
      return channelConfig.ownerAccountId;
    }
    const firstConnected = [...ClientManager.clients.keys()][0];
    return firstConnected || (channelConfig && channelConfig.ownerAccountId) || null;
  }

  _resolveClientForLink(link) {
    const ClientManager = require('../../core/telegram/ClientManager');
    const accountId = this._getAccountIdForLink(link);
    return { accountId, client: accountId ? ClientManager.getClient(accountId) : null };
  }

  async _downloadGroup(link) {
    const groupFilter = getGroupFilter(link);
    const attempt = Number(link.mediaDownloadAttempts) || 1;
    const { accountId, client } = this._resolveClientForLink(link);

    let mediaId = null;
    let mediaType = 'unknown';

    try {
      if (!client) throw new Error('No connected Telegram client available for media download');

      const messages = await client.getMessages(link.sourceChannelId, {
        ids: [link.telegramMessageId],
      });
      const fullMessage = messages && messages[0];
      if (!fullMessage || !fullMessage.media) {
        throw new Error('Telegram message or media was not found when fetching the download');
      }

      mediaType = this._getMediaType(fullMessage.media);
      const extension = this._getExtension(fullMessage.media);
      mediaId = buildMediaId(fullMessage.date || link.createdAt, link.sourceChannelId, link.telegramMessageId);
      const finalPath = path.join(MEDIA_DIR, `${mediaId}${extension}`);

      // If a previous attempt wrote the file but crashed before updating MongoDB,
      // reuse the complete file instead of downloading it again.
      let existingFile = false;
      try {
        const stats = await fs.promises.stat(finalPath);
        existingFile = stats.isFile() && stats.size > 0;
      } catch (_) {
        existingFile = false;
      }

      if (!existingFile) {
        const buffer = await client.downloadMedia(fullMessage.media, { workers: 1 });
        if (!buffer || buffer.length === 0) {
          throw new Error('Telegram media download returned no data');
        }

        const temporaryPath = `${finalPath}.part-${process.pid}-${Date.now()}`;
        try {
          await fs.promises.writeFile(temporaryPath, buffer);
          await fs.promises.rename(temporaryPath, finalPath);
        } catch (writeError) {
          await fs.promises.rm(temporaryPath, { force: true }).catch(() => {});
          throw writeError;
        }
      }

      const stats = await fs.promises.stat(finalPath);
      await Link.updateMany(
        { ...groupFilter, mediaStatus: 'PROCESSING' },
        {
          $set: {
            mediaId,
            mediaStatus: 'COMPLETED',
            mediaDownloadCompletedAt: new Date(),
            mediaDownloadStartedAt: null,
            mediaDownloadNextAttemptAt: null,
            mediaDownloadError: null,
          },
        },
      );

      console.log(
        `[MediaDownloader] Download completed | account=${accountId || 'fallback'} | channel=${link.sourceChannelId} | message=${link.telegramMessageId} | type=${mediaType} | file=${mediaId}${extension} | sizeMB=${(stats.size / (1024 * 1024)).toFixed(2)} | attempt=${attempt}.`,
      );
    } catch (error) {
      await this._markGroupFailed(link, error, { accountId, mediaType, attempt });
    }
  }

  async _markGroupFailed(link, error, details = {}) {
    const errorMessage = getSafeErrorMessage(error);
    const floodWaitSeconds = getFloodWaitSeconds(error);
    if (floodWaitSeconds && details.accountId) {
      TelegramRateLimitManager.deferAccount(details.accountId, floodWaitSeconds, 'media download');
    }
    const attempt = Number(details.attempt) || 1;
    const canRetry = attempt < this.getMaxAttempts();
    const retryDelayMs = floodWaitSeconds
      ? floodWaitSeconds * 1000
      : this.getRetryDelayMs(attempt);
    const nextAttemptAt = canRetry ? new Date(Date.now() + retryDelayMs) : null;

    await Link.updateMany(
      { ...getGroupFilter(link), mediaStatus: 'PROCESSING' },
      {
        $set: {
          mediaStatus: canRetry ? 'PENDING' : 'FAILED',
          mediaId: canRetry ? LEGACY_PENDING : `error - ${errorMessage.slice(0, 180)}`,
          mediaDownloadStartedAt: null,
          mediaDownloadCompletedAt: null,
          mediaDownloadNextAttemptAt: nextAttemptAt,
          mediaDownloadError: errorMessage,
        },
      },
    );

    if (floodWaitSeconds) {
      console.warn(
        `[MediaDownloader] Telegram FloodWait | account=${details.accountId || 'unknown'} | channel=${link.sourceChannelId} | message=${link.telegramMessageId} | waitSeconds=${floodWaitSeconds}. No retry will occur before Telegram's wait expires.`,
      );
    } else {
      console.error(
        `[MediaDownloader] Download failed | account=${details.accountId || 'unknown'} | channel=${link.sourceChannelId} | message=${link.telegramMessageId} | type=${details.mediaType || 'unknown'} | attempt=${attempt}/${this.getMaxAttempts()} | retry=${canRetry} | error=${errorMessage}`,
      );
    }
  }

  _getMediaType(media) {
    const className = media.className || '';
    if (className === 'MessageMediaPhoto') return 'photo';
    if (className === 'MessageMediaDocument') {
      const mimeType = media.document && media.document.mimeType;
      if (mimeType) return mimeType;
      return 'document';
    }
    return className || 'unknown';
  }

  _getExtension(media) {
    const className = media.className || '';
    if (className === 'MessageMediaDocument') {
      const mimeType = (media.document && media.document.mimeType || '').split(';')[0].trim().toLowerCase();
      const mimeMap = {
        'video/mp4': '.mp4',
        'video/x-matroska': '.mkv',
        'video/webm': '.webm',
        'video/quicktime': '.mov',
        'video/x-msvideo': '.avi',
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/gif': '.gif',
        'image/webp': '.webp',
        'audio/mpeg': '.mp3',
        'audio/ogg': '.ogg',
        'application/pdf': '.pdf',
      };
      return mimeMap[mimeType] || '.bin';
    }
    if (className === 'MessageMediaPhoto') return '.jpg';
    return '.bin';
  }

  getFilePath(mediaId) {
    const extensions = [
      '.mp4', '.mkv', '.webm', '.mov', '.avi', '.jpg', '.jpeg',
      '.png', '.gif', '.webp', '.mp3', '.ogg', '.pdf', '.bin',
    ];
    for (const extension of extensions) {
      const filePath = path.join(MEDIA_DIR, `${mediaId}${extension}`);
      if (fs.existsSync(filePath)) return filePath;
    }
    return null;
  }
}

module.exports = new MediaDownloader();
