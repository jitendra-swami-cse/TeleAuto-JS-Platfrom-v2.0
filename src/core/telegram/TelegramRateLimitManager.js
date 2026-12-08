/**
 * Coordinates Telegram FloodWait cooldowns across workers sharing an account.
 * The cooldown is intentionally in-memory; Telegram remains the source of
 * truth and will return FloodWait again if the application is restarted early.
 */
class TelegramRateLimitManager {
  constructor() {
    this.cooldowns = new Map(); // accountId -> { until, source }
    this.recentEventCount = 0;
  }

  deferAccount(accountId, seconds, source = 'Telegram request') {
    if (!accountId || !Number.isFinite(Number(seconds)) || Number(seconds) <= 0) return null;

    this.recentEventCount += 1;
    const until = Date.now() + Math.ceil(Number(seconds)) * 1000;
    const existing = this.cooldowns.get(accountId);
    const nextUntil = Math.max(existing ? existing.until : 0, until);
    this.cooldowns.set(accountId, { until: nextUntil, source });
    return new Date(nextUntil);
  }

  getRemainingSeconds(accountId) {
    if (!accountId) return 0;
    const cooldown = this.cooldowns.get(accountId);
    if (!cooldown) return 0;

    const remainingMs = cooldown.until - Date.now();
    if (remainingMs <= 0) {
      this.cooldowns.delete(accountId);
      return 0;
    }
    return Math.ceil(remainingMs / 1000);
  }

  consumeRecentEventCount() {
    const count = this.recentEventCount;
    this.recentEventCount = 0;
    return count;
  }

  getUntil(accountId) {
    const remainingSeconds = this.getRemainingSeconds(accountId);
    if (remainingSeconds <= 0) return null;
    return new Date(Date.now() + remainingSeconds * 1000);
  }
}

module.exports = new TelegramRateLimitManager();
