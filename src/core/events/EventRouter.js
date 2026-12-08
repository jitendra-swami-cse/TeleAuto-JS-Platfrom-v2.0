const SourceChannelFilter = require('../../modules/monitoring/SourceChannelFilter');
const MonitoringModule = require('../../modules/monitoring/MonitoringModule');
const ConverterListener = require('../../modules/conversion/ConverterListener');
const ConfigManager = require('../config/ConfigManager');

class EventRouter {
  handleNewMessage(accountId) {
    return async (event) => {
      const message = event.message;
      if (!message) return;

      try {
        // Source-channel processing and converter replies are independent routes.
        const sourceChannel = SourceChannelFilter.isSourceChannel(message);
        if (sourceChannel) {
          await MonitoringModule.processMessage(message, accountId, sourceChannel);
          return;
        }

        if (message.isPrivate && ConfigManager.appConfig.converters) {
          await ConverterListener.processMessage(message, accountId);
        }
      } catch (error) {
        console.error(
          `[EventRouter][Account: ${accountId}] Message event processing failed | message=${message.id || 'unknown'} | error=${error.message}`,
        );
      }
    };
  }
}

module.exports = new EventRouter();
