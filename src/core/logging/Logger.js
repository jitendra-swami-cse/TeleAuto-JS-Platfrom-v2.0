const fs = require('fs');
const path = require('path');
const util = require('util');
const winston = require('winston');

const TIME_ZONE = 'Asia/Kolkata';
const RECENT_LOG_LIMIT = 100;

function getIstParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function formatIstTimestamp(date = new Date()) {
  const parts = getIstParts(date);
  return `${parts.hour}:${parts.minute}:${parts.second} ${parts.day}-${parts.month}-${parts.year}`;
}

function formatIstFilenameTimestamp(date = new Date()) {
  const parts = getIstParts(date);
  return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}-${parts.minute}-${parts.second}`;
}

class Logger {
  constructor() {
    this.logger = null;
    this.initialized = false;
    this.originalConsole = null;
    this.lastError = null;
    this.lastErrorAt = null;
    this.logDirectory = null;
    this.activeLogFile = null;
    this.retentionTimer = null;
    this.recentLogLines = [];
    this.dashboardEnabled = false;
  }

  initialize(config = {}) {
    if (this.initialized) return this.logger;

    const retentionDaysValue = Number(config.deleteLogFilesAfterDays ?? config.logRetentionDays ?? 5);
    const retentionDays = Number.isFinite(retentionDaysValue) && retentionDaysValue >= 0 ? retentionDaysValue : 5;
    const logDirectory = config.logDirectory || 'logs';
    const projectRoot = path.resolve(__dirname, '../../..');
    this.logDirectory = path.resolve(projectRoot, logDirectory);
    fs.mkdirSync(this.logDirectory, { recursive: true });
    this._deleteExpiredLogs(retentionDays);

    const startedAt = new Date();
    const baseName = `${formatIstFilenameTimestamp(startedAt)}.log`;
    let filename = baseName;
    if (fs.existsSync(path.join(this.logDirectory, filename))) {
      let suffix = 2;
      filename = `${formatIstFilenameTimestamp(startedAt)}-${suffix}.log`;
      while (fs.existsSync(path.join(this.logDirectory, filename))) {
        filename = `${formatIstFilenameTimestamp(startedAt)}-${++suffix}.log`;
      }
    }
    this.activeLogFile = path.join(this.logDirectory, filename);

    this.logger = winston.createLogger({
      level: config.logLevel || 'info',
      format: winston.format.combine(
        winston.format.timestamp({ format: () => formatIstTimestamp(new Date()) }),
        winston.format.printf(({ timestamp, level, message }) => `${timestamp} [${level.toUpperCase()}] ${message}`),
      ),
      transports: [new winston.transports.File({ filename: this.activeLogFile, options: { flags: 'a' } })],
      exitOnError: false,
    });

    this._captureConsole();
    this.initialized = true;
    this.retentionTimer = setInterval(() => this._deleteExpiredLogs(retentionDays), 6 * 60 * 60 * 1000);
    if (this.retentionTimer.unref) this.retentionTimer.unref();
    console.info(`[Logger] Execution log: ${filename} | timezone: ${TIME_ZONE} | retention: ${retentionDays} day(s).`);
    return this.logger;
  }

  _deleteExpiredLogs(retentionDays) {
    if (!this.logDirectory || !fs.existsSync(this.logDirectory)) return;
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const logPatterns = [
      /^\d{2}-\d{2}-\d{4} \d{2}-\d{2}-\d{2}(?:-\d+)?(?: TeleAutoSystemSummary)?\.log$/,
      /^\d{4}-\d{2}-\d{2} \d{2}-\d{2}(?:-\d{2}(?:-\d+)?)?(?: TeleAutoSystemSummary)?\.log$/,
    ];

    for (const name of fs.readdirSync(this.logDirectory)) {
      if (!logPatterns.some((pattern) => pattern.test(name))) continue;
      const filePath = path.join(this.logDirectory, name);
      try {
        const stat = fs.statSync(filePath);
        if (stat.isFile() && stat.mtimeMs < cutoff && filePath !== this.activeLogFile) fs.unlinkSync(filePath);
      } catch (error) {
        // Retention cleanup is best-effort and must never interrupt startup.
      }
    }
  }

  _recordRecentLog(level, message) {
    if (String(level).toLowerCase() === 'debug') return;

    const timestamp = formatIstTimestamp(new Date());
    const lines = String(message).split(/\r?\n/);
    for (const line of lines) {
      this.recentLogLines.push(`${timestamp} [${String(level).toUpperCase()}] ${line}`);
    }

    if (this.recentLogLines.length > RECENT_LOG_LIMIT) {
      this.recentLogLines.splice(0, this.recentLogLines.length - RECENT_LOG_LIMIT);
    }
  }

  _captureConsole() {
    if (this.originalConsole) return;

    this.originalConsole = {
      log: console.log.bind(console),
      info: console.info.bind(console),
      warn: console.warn.bind(console),
      error: console.error.bind(console),
    };

    for (const [method, level] of Object.entries({ log: 'info', info: 'info', warn: 'warn', error: 'error' })) {
      const original = this.originalConsole[method];
      console[method] = (...args) => {
        const message = util.format(...args);
        this._recordRecentLog(level, message);

        if (!this.dashboardEnabled) original(...args);
        if (level === 'error') {
          this.lastError = message;
          this.lastErrorAt = new Date();
        }
        if (this.logger) this.logger.log({ level, message });
      };
    }
  }

  enableTerminalDashboard() {
    if (!process.stdout.isTTY || process.env.TELEAUTO_DISABLE_DASHBOARD === '1') return false;
    if (this.dashboardEnabled) return true;

    this.dashboardEnabled = true;
    process.stdout.write('\x1b[?1049h\x1b[?25l');
    return true;
  }

  disableTerminalDashboard() {
    if (!this.dashboardEnabled) return;
    this.dashboardEnabled = false;
    process.stdout.write('\x1b[?25h\x1b[?1049l');
  }

  getRecentLogLines(limit = 5) {
    return this.recentLogLines.slice(-Math.max(0, limit));
  }

  formatTimestamp(date = new Date()) {
    return formatIstTimestamp(date);
  }

  getLastError() {
    return this.lastError ? { message: this.lastError, at: this.lastErrorAt } : null;
  }

  debug(message, metadata) {
    if (this.logger) this.logger.debug(message, metadata);
  }

  info(message, metadata) {
    this._recordRecentLog('info', message);
    if (!this.dashboardEnabled && this.originalConsole) this.originalConsole.info(message);
    if (this.logger) this.logger.info(message, metadata);
  }

  warn(message, metadata) {
    this._recordRecentLog('warn', message);
    if (!this.dashboardEnabled && this.originalConsole) this.originalConsole.warn(message);
    if (this.logger) this.logger.warn(message, metadata);
  }

  error(message, metadata) {
    this._recordRecentLog('error', message);
    this.lastError = String(message);
    this.lastErrorAt = new Date();
    if (!this.dashboardEnabled && this.originalConsole) this.originalConsole.error(message);
    if (this.logger) this.logger.error(message, metadata);
  }

  async close() {
    this.disableTerminalDashboard();
    if (this.retentionTimer) clearInterval(this.retentionTimer);
    this.retentionTimer = null;
    if (!this.logger) return;

    const active = this.logger;
    this.logger = null;
    await new Promise((resolve) => active.end(resolve));
    this.initialized = false;
  }
}

module.exports = new Logger();
