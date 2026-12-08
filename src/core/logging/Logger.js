const fs = require('fs');
const path = require('path');
const util = require('util');
const winston = require('winston');

function pad(value) { return String(value).padStart(2, '0'); }
function formatLocalDate(date, withSeconds = false) {
  const base = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
  return withSeconds ? `${base}-${pad(date.getSeconds())}` : base;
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
    const baseName = `${formatLocalDate(startedAt)}.log`;
    let filename = baseName;
    if (fs.existsSync(path.join(this.logDirectory, filename))) {
      filename = `${formatLocalDate(startedAt, true)}.log`;
      let suffix = 2;
      while (fs.existsSync(path.join(this.logDirectory, filename))) {
        filename = `${formatLocalDate(startedAt, true)}-${suffix++}.log`;
      }
    }
    this.activeLogFile = path.join(this.logDirectory, filename);

    this.logger = winston.createLogger({
      level: config.logLevel || 'info',
      format: winston.format.combine(
        winston.format.timestamp({ format: () => formatLocalDate(new Date(), true) }),
        winston.format.printf(({ timestamp, level, message }) => `${timestamp} [${level.toUpperCase()}] ${message}`),
      ),
      transports: [new winston.transports.File({ filename: this.activeLogFile, options: { flags: 'a' } })],
      exitOnError: false,
    });

    this._captureConsole();
    this.initialized = true;
    this.retentionTimer = setInterval(() => this._deleteExpiredLogs(retentionDays), 6 * 60 * 60 * 1000);
    if (this.retentionTimer.unref) this.retentionTimer.unref();
    console.info(`[Logger] Execution log: ${filename} | retention: ${retentionDays} day(s).`);
    return this.logger;
  }

  _deleteExpiredLogs(retentionDays) {
    if (!this.logDirectory || !fs.existsSync(this.logDirectory)) return;
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const logPattern = /^\d{4}-\d{2}-\d{2} \d{2}-\d{2}(?:-\d{2}(?:-\d+)?)?(?: TeleAutoSystemSummary)?\.log$/;
    for (const name of fs.readdirSync(this.logDirectory)) {
      if (!logPattern.test(name)) continue;
      const filePath = path.join(this.logDirectory, name);
      try {
        const stat = fs.statSync(filePath);
        if (stat.isFile() && stat.mtimeMs < cutoff && filePath !== this.activeLogFile) fs.unlinkSync(filePath);
      } catch (error) {
        // Retention cleanup is best-effort and must never interrupt startup.
      }
    }
  }

  _captureConsole() {
    if (this.originalConsole) return;
    this.originalConsole = {
      log: console.log.bind(console), info: console.info.bind(console),
      warn: console.warn.bind(console), error: console.error.bind(console),
    };
    for (const [method, level] of Object.entries({ log: 'info', info: 'info', warn: 'warn', error: 'error' })) {
      const original = this.originalConsole[method];
      console[method] = (...args) => {
        original(...args);
        const message = util.format(...args);
        if (level === 'error') { this.lastError = message; this.lastErrorAt = new Date(); }
        if (this.logger) this.logger.log({ level, message });
      };
    }
  }

  getLastError() { return this.lastError ? { message: this.lastError, at: this.lastErrorAt } : null; }
  debug(message, metadata) { if (this.logger) this.logger.debug(message, metadata); }
  info(message, metadata) { if (this.logger) this.logger.info(message, metadata); }
  warn(message, metadata) { if (this.logger) this.logger.warn(message, metadata); }
  error(message, metadata) {
    if (this.logger) {
      this.lastError = String(message);
      this.lastErrorAt = new Date();
      this.logger.error(message, metadata);
    }
  }

  async close() {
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
