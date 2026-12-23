const DeletionTask = require("../../models/DeletionTask");
const ClientManager = require("../../core/telegram/ClientManager");
const ConfigManager = require("../../core/config/ConfigManager");
const { getFloodWaitSeconds, getSafeErrorMessage } = require("../../core/telegram/TelegramErrorUtils");
const TelegramRateLimitManager = require("../../core/telegram/TelegramRateLimitManager");

class DeletionWorker {
  constructor() {
    this.intervalId = null;
    this.startupTimeoutId = null;
    this.isRunning = false;
    this.startedAt = null;
    this.lastRunAt = null;
    this.nextRunAt = null;
    this.intervalMs = null;
  }

  start() {
    if (this.intervalId) return;
    const intervalMinutes = ConfigManager.appConfig.autoDeletionCheckIntervalMinutes || 60;
    this.intervalMs = intervalMinutes * 60 * 1000;
    this.startedAt = new Date();
    this.nextRunAt = new Date(Date.now() + 5000);
    this.intervalId = setInterval(() => this.run(), this.intervalMs);
    console.log(`[DeletionWorker] Started polling for PENDING deletions every ${intervalMinutes} minute(s).`);
    // Run once shortly after startup, then follow the configured interval.
    this.startupTimeoutId = setTimeout(() => {
      this.startupTimeoutId = null;
      this.run();
    }, 5000);
  }

  stop() {
    if (this.startupTimeoutId) {
      clearTimeout(this.startupTimeoutId);
      this.startupTimeoutId = null;
    }
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  async run() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastRunAt = new Date();
    this.nextRunAt = this.intervalMs ? new Date(Date.now() + this.intervalMs) : null;
    try {
      await this.processTasks();
    } catch (err) {
      console.error("[DeletionWorker] Error:", err.message);
    } finally {
      this.isRunning = false;
    }
  }

  async processTasks() {
    const tasks = await DeletionTask.find({
      status: "PENDING",
      deleteAfter: { $lte: new Date() }
    }).limit(50);

    if (tasks.length === 0) return;
    
    console.log(`[DeletionWorker] Found ${tasks.length} message(s) ready for auto-deletion.`);

    for (const task of tasks) {
      try {
        const client = ClientManager.getClient(task.broadcasterAccountId);
        if (!client) {
           throw new Error(`Client for account ${task.broadcasterAccountId} not found or disconnected.`);
        }

        const accountWaitSeconds = TelegramRateLimitManager.getRemainingSeconds(task.broadcasterAccountId);
        if (accountWaitSeconds > 0) {
          task.deleteAfter = new Date(Date.now() + accountWaitSeconds * 1000);
          task.errorMessage = `Account FloodWait cooldown: ${accountWaitSeconds} seconds remaining`;
          await task.save();
          continue;
        }

        // Send deletion request to Telegram API
        await client.deleteMessages(task.destinationChannelId, [task.messageIdToDelete], { revoke: true });

        // Update task on success
        task.status = "COMPLETED";
        await task.save();
        console.log(`[DeletionWorker] ✅ Successfully deleted message ${task.messageIdToDelete} in channel ${task.destinationChannelId}.`);

      } catch (error) {
        const floodWaitSeconds = getFloodWaitSeconds(error);
        const safeError = getSafeErrorMessage(error);
        if (floodWaitSeconds) {
          TelegramRateLimitManager.deferAccount(task.broadcasterAccountId, floodWaitSeconds, 'message deletion');
          task.deleteAfter = new Date(Date.now() + floodWaitSeconds * 1000);
          task.errorMessage = `Telegram FloodWait: retry after ${floodWaitSeconds} seconds`;
          await task.save();
          console.warn(`[DeletionWorker] Telegram FloodWait | account=${task.broadcasterAccountId} | waitSeconds=${floodWaitSeconds}. Deletion task ${task._id} rescheduled.`);
        } else {
          console.error(`[DeletionWorker] Failed to delete message ${task.messageIdToDelete} for task ${task._id}: ${safeError}`);
          task.status = "FAILED";
          task.errorMessage = safeError;
          await task.save();
        }
      }
    }
  }
}

module.exports = new DeletionWorker();
