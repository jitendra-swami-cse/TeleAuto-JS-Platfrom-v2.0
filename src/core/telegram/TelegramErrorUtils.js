/**
 * Shared Telegram error helpers.
 * Keep FloodWait parsing in one place so every worker respects Telegram's
 * server-provided wait duration consistently.
 */
function getFloodWaitSeconds(error) {
  if (!error) return null;

  const candidates = [error.seconds, error.secondsToWait, error.value];
  for (const candidate of candidates) {
    const seconds = Number(candidate);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.ceil(seconds);
    }
  }

  const message = [error.message, error.errorMessage, error.toString()]
    .filter(Boolean)
    .join(' ');
  const match = message.match(/FLOOD_WAIT[_ ](\d+)/i) || message.match(/wait of\s+(\d+)\s+seconds?/i);
  return match ? Number(match[1]) : null;
}

function getSafeErrorMessage(error, maxLength = 500) {
  const message = error && error.message ? error.message : String(error || 'Unknown error');
  return message.replace(/[\r\n\t]/g, ' ').slice(0, maxLength);
}

module.exports = { getFloodWaitSeconds, getSafeErrorMessage };
