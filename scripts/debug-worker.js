/**
 * TeleAuto worker debugger.
 *
 * Usage:
 *   node --inspect-brk scripts/debug-worker.js monitoring
 *   node --inspect-brk scripts/debug-worker.js media
 *   node --inspect-brk scripts/debug-worker.js conversion
 *   node --inspect-brk scripts/debug-worker.js broadcast
 *   node --inspect-brk scripts/debug-worker.js all
 *
 * This intentionally does NOT run HistorySync automatically.
 * Attach a breakpoint in the relevant source function, then send a test
 * message manually to a configured source channel.
 */
require("dotenv").config();

const ConfigManager = require("../src/core/config/ConfigManager");
const DatabaseManager = require("../src/core/database/DatabaseManager");
const ClientManager = require("../src/core/telegram/ClientManager");
const ListenerManager = require("../src/core/telegram/ListenerManager");

const WORKERS = {
  monitoring: [],
  media: ["media"],
  conversion: ["batch"],
  "broadcast-creator": ["broadcastCreator"],
  broadcast: ["broadcast"],
  deletion: ["deletion"],
  cleanup: ["cleanup"],
  all: ["media", "batch", "broadcastCreator", "broadcast", "deletion", "cleanup"],
};

const workerModules = {
  media: () => require("../src/modules/media/MediaDownloader"),
  batch: () => require("../src/modules/conversion/BatchBuilder"),
  broadcastCreator: () => require("../src/modules/broadcast/BroadcastTaskCreator"),
  broadcast: () => require("../src/modules/broadcast/BroadcastWorker"),
  deletion: () => require("../src/modules/broadcast/DeletionWorker"),
  cleanup: () => require("../src/modules/media/MediaCleanupWorker"),
};

let startedWorkers = [];
let shuttingDown = false;

function log(message) {
  console.log(`[DEBUG-RUNNER] ${new Date().toISOString()} ${message}`);
}

async function connectAccounts() {
  const accounts = ConfigManager.getEnabledAccounts();
  if (!accounts.length) throw new Error("No enabled accounts configured.");

  for (const account of accounts) {
    log(`Connecting account=${account._id}`);
    const client = await ClientManager.connectAccount(account);
    ListenerManager.attachListeners(client, account);
    log(`Listener attached account=${account._id}`);
  }
}

function startWorker(name) {
  const worker = workerModules[name]();
  if (!worker || typeof worker.start !== "function") {
    throw new Error(`Worker "${name}" does not expose start().`);
  }
  worker.start();
  startedWorkers.push({ name, worker });
  log(`Started worker=${name}`);
}

async function run() {
  const target = process.argv[2] || "monitoring";
  if (!WORKERS[target]) {
    throw new Error(
      `Unknown target "${target}". Choose: ${Object.keys(WORKERS).join(", ")}`
    );
  }

  log(`Debug target=${target}`);
  ConfigManager.loadAll();
  await DatabaseManager.connect();
  await connectAccounts();

  // "monitoring" means live Telegram event routing only. The event router
  // invokes MonitoringModule and automatically starts MediaDownloader when
  // a qualifying source message with media is captured.
  if (target === "media") {
    // Also attach listeners so a manually sent source message can be captured.
    // Start the downloader for any already-pending media records.
    ClientManager.startMediaDownloader();
  }

  for (const name of WORKERS[target]) startWorker(name);

  if (target === "monitoring") {
    log("Listening for source messages. Send a test message manually.");
  } else {
    log(`Debug target "${target}" is running. Use breakpoints in the worker source.`);
  }

  log("Press Ctrl+C to stop.");
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log(`Shutdown requested (${signal}).`);

  for (const { name, worker } of [...startedWorkers].reverse()) {
    try {
      if (typeof worker.stop === "function") worker.stop();
      log(`Stopped worker=${name}`);
    } catch (error) {
      log(`Error stopping ${name}: ${error.stack || error.message}`);
    }
  }

  try {
    ClientManager.stopMediaDownloader();
    await ClientManager.disconnectAll();
  } catch (error) {
    log(`Telegram shutdown error: ${error.stack || error.message}`);
  }

  try {
    await DatabaseManager.disconnect();
  } catch (error) {
    log(`Database shutdown error: ${error.stack || error.message}`);
  }

  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

run().catch(async (error) => {
  console.error("[DEBUG-RUNNER] Fatal:", error.stack || error);
  await shutdown("startup-error");
});
