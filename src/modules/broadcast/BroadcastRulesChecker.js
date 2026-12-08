const BroadcastTask = require('../../models/BroadcastTask');

/**
 * Enforces independent rolling broadcast limits at global, account and
 * destination-channel scope. Only successfully completed sends consume quota.
 * All windows are rolling windows measured in milliseconds from the current
 * time, avoiding server-timezone and daylight-saving ambiguity.
 */
class BroadcastRulesChecker {
  _validLimit(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  _scopes(task) {
    const config = require('../../core/config/ConfigManager');
    const account = (config.accounts || []).find((item) => item._id === task.broadcasterAccountId);
    const destination = (config.destinationChannels || []).find(
      (item) => item.telegramChannelId === task.destinationChannelId,
    );

    return [
      { name: 'global', filter: {}, limits: config.appConfig.broadcastLimits || {} },
      {
        name: `account ${task.broadcasterAccountId}`,
        filter: { broadcasterAccountId: task.broadcasterAccountId },
        limits: account?.broadcastLimits || {},
      },
      {
        name: `destination ${task.destinationChannelId}`,
        filter: { destinationChannelId: task.destinationChannelId },
        limits: destination?.broadcastLimits || {},
      },
    ];
  }

  async check(task, now = new Date()) {
    const nowMs = now.getTime();
    const hourAgo = new Date(nowMs - 60 * 60 * 1000);
    const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000);

    for (const scope of this._scopes(task)) {
      const { maxPerHour, maxPerDay, minGapMinutes } = scope.limits || {};
      const hourlyLimit = this._validLimit(maxPerHour);
      const dailyLimit = this._validLimit(maxPerDay);
      const gapMinutes = this._validLimit(minGapMinutes);

      if (hourlyLimit) {
        const count = await BroadcastTask.countDocuments({
          ...scope.filter, status: 'COMPLETED', completedAt: { $gte: hourAgo },
        });
        if (count >= hourlyLimit) {
          const oldest = await BroadcastTask.find({
            ...scope.filter, status: 'COMPLETED', completedAt: { $gte: hourAgo },
          }).sort({ completedAt: 1 }).limit(1);
          const releaseAt = oldest[0]?.completedAt
            ? new Date(new Date(oldest[0].completedAt).getTime() + 60 * 60 * 1000)
            : new Date(nowMs + 60 * 1000);
          return { allowed: false, scope: scope.name, reason: `hourly limit reached (${count}/${hourlyLimit})`, releaseAt };
        }
      }

      if (dailyLimit) {
        const count = await BroadcastTask.countDocuments({
          ...scope.filter, status: 'COMPLETED', completedAt: { $gte: dayAgo },
        });
        if (count >= dailyLimit) {
          const oldest = await BroadcastTask.find({
            ...scope.filter, status: 'COMPLETED', completedAt: { $gte: dayAgo },
          }).sort({ completedAt: 1 }).limit(1);
          const releaseAt = oldest[0]?.completedAt
            ? new Date(new Date(oldest[0].completedAt).getTime() + 24 * 60 * 60 * 1000)
            : new Date(nowMs + 60 * 1000);
          return { allowed: false, scope: scope.name, reason: `daily limit reached (${count}/${dailyLimit})`, releaseAt };
        }
      }

      if (gapMinutes) {
        const latest = await BroadcastTask.find({
          ...scope.filter, status: 'COMPLETED',
        }).sort({ completedAt: -1 }).limit(1);
        const completedAt = latest[0]?.completedAt ? new Date(latest[0].completedAt).getTime() : null;
        if (completedAt && nowMs < completedAt + gapMinutes * 60 * 1000) {
          return {
            allowed: false,
            scope: scope.name,
            reason: `minimum gap not reached (${gapMinutes} minutes)`,
            releaseAt: new Date(completedAt + gapMinutes * 60 * 1000),
          };
        }
      }
    }

    return { allowed: true };
  }
}

module.exports = new BroadcastRulesChecker();
