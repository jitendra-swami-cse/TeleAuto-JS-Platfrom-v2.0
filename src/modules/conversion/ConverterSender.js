const ConfigManager = require("../../core/config/ConfigManager");
const ClientManager = require("../../core/telegram/ClientManager");
const ConversionBatch = require("../../models/ConversionBatch");
const Link = require("../../models/Link");
const { getFloodWaitSeconds, getSafeErrorMessage } = require("../../core/telegram/TelegramErrorUtils");
const TelegramRateLimitManager = require("../../core/telegram/TelegramRateLimitManager");

class ConverterSender {
  async sendBatch(batch, links) {
    const providerConfig = ConfigManager.appConfig.converters?.find(
      c => c.providerId === batch.providerId
    );

    if (!providerConfig) {
      console.error(`[ConverterSender] 🛑 Provider config not found for providerId: ${batch.providerId}`);
      batch.status = "FAILED_TO_SEND";
      await batch.save();
      await Link.updateMany({ _id: { $in: batch.linkIds } }, { $set: { conversionStatus: "FAILED_TO_SEND" } });
      return;
    }

    const account = ConfigManager.getEnabledAccounts().find(a => a._id === providerConfig.accountId);
    if (!account) {
      console.error(`[ConverterSender] 🛑 Account ${providerConfig.accountId} not found or not enabled.`);
      return;
    }

    const client = ClientManager.getClient(account._id);
    if (!client) {
      console.error(`[ConverterSender] 🛑 Client for account ${account._id} not connected.`);
      return;
    }

    const accountWaitSeconds = TelegramRateLimitManager.getRemainingSeconds(account._id);
    if (accountWaitSeconds > 0) {
      batch.status = "CREATED";
      batch.retryAt = new Date(Date.now() + accountWaitSeconds * 1000);
      batch.lastSendError = `Account FloodWait cooldown: ${accountWaitSeconds} seconds remaining`;
      await batch.save();
      console.log(`[ConverterSender] Account ${account._id} is cooling down. Batch ${batch._id} deferred for ${accountWaitSeconds}s.`);
      return;
    }

    const botUsername = providerConfig.botUsername;
    if (!botUsername) {
      console.error(`[ConverterSender] 🛑 botUsername not specified in provider config for ${batch.providerId}!`);
      return;
    }

    // Build the deterministic template
    let messageText = "";
    links.forEach((link, index) => {
      messageText += `${index + 1}. - ${link._id.toString()} - ${link.originalUrl} |\n`;
    });

    try {
      console.log(
        `[ConverterSender] 📤 Sending batch ${batch._id} (${links.length} links) to ${botUsername}...`,
      );

      const sentMessage = await client.sendMessage(botUsername, {
        message: messageText,
      });

      batch.requestMessageId = sentMessage.id;
      batch.status = "SENT";
      batch.converterAccountId = account._id;
      batch.sentAt = new Date();
      batch.retryAt = null;
      batch.lastSendError = null;
      await batch.save();

      // Update link statuses
      await Link.updateMany(
        { _id: { $in: batch.linkIds } },
        {
          $set: {
            conversionStatus: "BATCH_SENT",
            conversionBatchId: batch._id,
          },
        },
      );

      console.log(
        `[ConverterSender] ⏳ Batch sent successfully! Waiting for bot response...`,
      );
    } catch (err) {
      const floodWaitSeconds = getFloodWaitSeconds(err);
      const safeError = getSafeErrorMessage(err);
      if (floodWaitSeconds) {
        TelegramRateLimitManager.deferAccount(account._id, floodWaitSeconds, 'conversion batch send');
        batch.status = "CREATED";
        batch.retryAt = new Date(Date.now() + floodWaitSeconds * 1000);
        batch.lastSendError = `Telegram FloodWait: retry after ${floodWaitSeconds} seconds`;
        await batch.save();
        console.warn(`[ConverterSender] Telegram FloodWait | account=${account._id} | waitSeconds=${floodWaitSeconds}. Batch ${batch._id} remains CREATED and will retry after the wait.`);
        return;
      }

      console.error(`[ConverterSender] Failed to send batch ${batch._id}: ${safeError}`);
      batch.status = "FAILED_TO_SEND";
      batch.lastSendError = safeError;
      await batch.save();

      await Link.updateMany(
        { _id: { $in: batch.linkIds } },
        { $set: { conversionStatus: "FAILED_TO_SEND" } },
      );
    }
  }
}

module.exports = new ConverterSender();
