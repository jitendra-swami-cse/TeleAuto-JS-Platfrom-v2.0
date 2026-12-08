'use strict';

// Dependency-free worker integration tests. MongoDB and Telegram are replaced
// with deterministic in-memory fakes; production worker code is exercised.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const projectRoot = path.resolve(__dirname, '..');
const mediaDir = path.join(projectRoot, 'data', 'media');
const originalLoad = Module._load;
const links = [];
const tasks = [];
const deletions = [];
const messages = [];
const clients = new Map();
let sequence = 1;
let config = {};
let sourceChannels = [];
let destinationChannels = [];
let enabledAccounts = [];
const cooldowns = new Map();

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((part) => matches(doc, part));
    const actual = doc[key];
    if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
      return Object.entries(expected).every(([op, value]) => {
        if (op === '$exists') return value ? actual !== undefined : actual === undefined;
        if (op === '$lte') return actual != null && new Date(actual) <= new Date(value);
        if (op === '$gte') return actual != null && new Date(actual) >= new Date(value);
        if (op === '$in') return value.includes(actual);
        if (op === '$nin') return !value.includes(actual);
        if (op === '$ne') return actual !== value;
        if (op === '$not' && value instanceof RegExp) return !value.test(String(actual || ''));
        return true;
      });
    }
    if (expected instanceof RegExp) return expected.test(String(actual || ''));
    return String(actual) === String(expected);
  });
}
function applyUpdate(doc, update) {
  if (update.$set) Object.assign(doc, update.$set);
  if (update.$inc) for (const [key, amount] of Object.entries(update.$inc)) doc[key] = (Number(doc[key]) || 0) + amount;
  if (update.$push) for (const [key, value] of Object.entries(update.$push)) (doc[key] ||= []).push(value);
  if (update.$pull) for (const [key, value] of Object.entries(update.$pull)) doc[key] = (doc[key] || []).filter((entry) => entry !== value);
}
function queryList(collection, filter) {
  let rows = collection.filter((item) => matches(item, filter));
  const query = {
    sort(spec) { const [key, dir] = Object.entries(spec)[0] || []; if (key) rows = rows.sort((a,b) => (new Date(a[key] || 0) - new Date(b[key] || 0)) * dir); return query; },
    limit(n) { rows = rows.slice(0, n); return query; },
    select() { return query; },
    lean() { return Promise.resolve(rows); },
    then(resolve, reject) { return Promise.resolve(rows).then(resolve, reject); },
  };
  return query;
}
const Link = {
  find: (filter) => queryList(links, filter),
  countDocuments: async (filter) => links.filter((item) => matches(item, filter)).length,
  findOneAndUpdate: async (filter, update) => { const doc = links.find((item) => matches(item, filter)); if (doc) applyUpdate(doc, update); return doc || null; },
  updateMany: async (filter, update) => { const found = links.filter((item) => matches(item, filter)); found.forEach((doc) => applyUpdate(doc, update)); return { modifiedCount: found.length }; },
  findById: async (id) => links.find((item) => String(item._id) === String(id)) || null,
  create: async (doc) => { const row = { _id: `link-${sequence++}`, ...doc, createdAt: new Date(), save: async function(){ return this; } }; links.push(row); return row; },
  aggregate: async () => [],
  findByIdAndUpdate: async (id, update) => { const doc = links.find((item) => String(item._id) === String(id)); if (doc) applyUpdate(doc, update); return doc || null; },
};
const BroadcastTask = {
  find: (filter) => queryList(tasks, filter),
  countDocuments: async (filter) => tasks.filter((item) => matches(item, filter)).length,
  create: async (doc) => { const row = { _id: `task-${sequence++}`, ...doc, save: async function(){ return this; } }; tasks.push(row); return row; },
  insertMany: async (docs) => { const rows = docs.map((doc) => ({ _id: `task-${sequence++}`, ...doc, save: async function(){ return this; } })); tasks.push(...rows); return rows; },
};
const DeletionTask = { create: async (doc) => { deletions.push(doc); return doc; }, find: (filter) => queryList(deletions, filter), countDocuments: async (filter) => deletions.filter((item) => matches(item, filter)).length };
const Message = { create: async (doc) => { messages.push(doc); return doc; } };
const ConversionBatch = { findOne: async () => null, countDocuments: async () => 0 };
const Logger = { getLastError: () => null };
const ConfigManager = {
  get appConfig() { return config; },
  get accounts() { return enabledAccounts; },
  get sourceChannels() { return sourceChannels; },
  get destinationChannels() { return destinationChannels; },
  getEnabledAccounts: () => enabledAccounts,
};
const ClientManager = {
  clients,
  getClient: (id) => clients.get(id) || null,
  startMediaDownloader: async () => true,
};
const TelegramRateLimitManager = {
  recentEventCount: 0,
  consumeRecentEventCount() { const count = this.recentEventCount; this.recentEventCount = 0; return count; },
  deferAccount(id, seconds, source) { cooldowns.set(id, { until: Date.now() + seconds * 1000, source }); },
  getRemainingSeconds(id) { const item = cooldowns.get(id); return item ? Math.max(0, Math.ceil((item.until - Date.now()) / 1000)) : 0; },
};
const TelegramErrorUtils = {
  getFloodWaitSeconds: (error) => Number(error && (error.floodWaitSeconds || error.seconds)) || 0,
  getSafeErrorMessage: (error) => String(error && error.message || error),
};

let MediaDownloader;
Module._load = function(request, parent, isMain) {
  if (request === '../../models/Link' && parent?.filename?.includes('/src/modules/')) return Link;
  if (request === '../../models/BroadcastTask') return BroadcastTask;
  if (request === '../../models/DeletionTask') return DeletionTask;
  if (request === '../../models/Message') return Message;
  if (request === '../../models/ConversionBatch') return ConversionBatch;
  if (request === '../../core/logging/Logger') return Logger;
  if (request === '../../core/config/ConfigManager') return ConfigManager;
  if (request === '../../core/telegram/ClientManager') return ClientManager;
  if (request === '../../core/telegram/TelegramErrorUtils') return TelegramErrorUtils;
  if (request === '../../core/telegram/TelegramRateLimitManager') return TelegramRateLimitManager;
  if (request === '../media/MediaDownloader') return MediaDownloader;
  return originalLoad.call(this, request, parent, isMain);
};

function cleanupTestMedia() {
  const testMessageIds = new Set(['102', '202', '303', '401', '402', '1101']);
  for (const name of fs.readdirSync(mediaDir)) {
    if (name.startsWith('phase34-') || [...testMessageIds].some((id) => new RegExp(`-11-${id}-001\\.(jpg|mp4)$`).test(name))) {
      fs.rmSync(path.join(mediaDir, name), { force: true });
    }
  }
}
function reset() {
  links.splice(0); tasks.splice(0); deletions.splice(0); clients.clear(); cooldowns.clear();
  messages.splice(0); sequence = 1; config = { broadcastLimits: {}, mediaDownloadConcurrency: 1, mediaMaxAttempts: 2, mediaProcessingTimeoutSeconds: 900, mediaRetryDelaySeconds: 1, broadcastMediaWaitTimeoutSeconds: 240, pollInterval: 1 };
  sourceChannels = [{ telegramChannelId: '-10011', ownerAccountId: 'acct1' }];
  destinationChannels = [{ telegramChannelId: '-100dest1', title: 'Dest One', autoDeletionAfterHours: 0 }, { telegramChannelId: '-100dest2', title: 'Dest Two', autoDeletionAfterHours: 0 }];
  enabledAccounts = [{ _id: 'acct1', enabled: true, broadcastingEnabled: true }];
  MediaDownloader.intervalId = null; MediaDownloader.initialized = true; MediaDownloader.initializationPromise = null;
  MediaDownloader.activeDownloads.clear(); MediaDownloader.stopping = false; MediaDownloader.isPolling = false;
  cleanupTestMedia();
}
function addLink(overrides = {}) {
  const row = { _id: `link-${sequence++}`, sourceChannelId: '-10011', telegramMessageId: sequence + 100, mediaStatus: 'PROCESSING', mediaId: 'processing', mediaDownloadAttempts: 1, mediaDownloadStartedAt: new Date(), createdAt: new Date(), conversionStatus: 'COMPLETED', broadcastStatus: 'TASKS_CREATED', convertedUrl: 'https://converted.example/x', ...overrides, save: async function(){ return this; } };
  links.push(row); return row;
}
function fakeClient(mediaById = new Map()) {
  const sent = [];
  return {
    sent,
    async getMessages(channelId, options) { return [mediaById.get(options.ids[0])]; },
    async downloadMedia(media) { if (media.fail) { const e = new Error('simulated download failure'); if (media.floodWaitSeconds) e.floodWaitSeconds = media.floodWaitSeconds; throw e; } return Buffer.from(media.bytes || 'fake-media-bytes'); },
    async sendFile(channel, options) { sent.push({ type: 'file', channel, options }); return { id: 700 + sent.length }; },
    async sendMessage(channel, options) { sent.push({ type: 'text', channel, options }); return { id: 800 + sent.length }; },
    async deleteMessages() { return true; },
  };
}
function mediaPhoto(bytes='photo') { return { className: 'MessageMediaPhoto', bytes }; }
function mediaVideo(bytes='video') { return { className: 'MessageMediaDocument', document: { mimeType: 'video/mp4' }, bytes }; }

async function test(name, fn) {
  try { await fn(); console.log(`PASS ${name}`); return true; }
  catch (error) { console.error(`FAIL ${name}\n${error.stack || error}`); return false; }
}

async function main() {
  fs.mkdirSync(mediaDir, { recursive: true });
  MediaDownloader = require('../src/modules/media/MediaDownloader');
  const BroadcastWorker = require('../src/modules/broadcast/BroadcastWorker');
  const results = [];

  results.push(await test('photo download writes a non-empty JPG and updates status', async () => {
    reset(); const link = addLink(); const client = fakeClient(new Map([[link.telegramMessageId, { date: new Date('2026-01-02T03:04:05Z'), media: mediaPhoto() }]])); clients.set('acct1', client);
    await MediaDownloader._downloadGroup(link);
    assert.equal(link.mediaStatus, 'COMPLETED'); assert.ok(fs.statSync(MediaDownloader.getFilePath(link.mediaId)).size > 0);
    assert.ok(fs.existsSync(path.join(mediaDir, `${link.mediaId}.jpg`)));
  }));

  results.push(await test('video download preserves MP4 extension and bytes', async () => {
    reset(); const link = addLink({ telegramMessageId: 202 }); const client = fakeClient(new Map([[202, { date: new Date('2026-01-02T03:04:05Z'), media: mediaVideo('video-payload') }]])); clients.set('acct1', client);
    await MediaDownloader._downloadGroup(link);
    const file = path.join(mediaDir, `${link.mediaId}.mp4`); assert.ok(fs.existsSync(file)); assert.equal(fs.readFileSync(file, 'utf8'), 'video-payload');
  }));

  results.push(await test('multiple URLs from one source message share one media download', async () => {
    reset(); const a = addLink({ telegramMessageId: 303 }); const b = addLink({ telegramMessageId: 303, originalUrl: 'https://other.example' });
    let downloads = 0; const client = fakeClient(new Map([[303, { date: new Date(), media: mediaPhoto() }]])); const original = client.downloadMedia.bind(client); client.downloadMedia = async (...args) => { downloads++; return original(...args); }; clients.set('acct1', client);
    await MediaDownloader._downloadGroup(a);
    assert.equal(downloads, 1); assert.equal(a.mediaStatus, 'COMPLETED'); assert.equal(b.mediaStatus, 'COMPLETED'); assert.equal(a.mediaId, b.mediaId);
  }));

  results.push(await test('global concurrency never exceeds configured limit', async () => {
    reset(); config.mediaDownloadConcurrency = 2; const a = addLink({ telegramMessageId: 401, mediaStatus: 'PENDING', mediaDownloadAttempts: 0 }); const b = addLink({ telegramMessageId: 402, mediaStatus: 'PENDING', mediaDownloadAttempts: 0 }); const c = addLink({ telegramMessageId: 403, mediaStatus: 'PENDING', mediaDownloadAttempts: 0 });
    let active = 0, peak = 0; const mediaMap = new Map([401,402,403].map(id => [id, { date: new Date(), media: mediaPhoto() }])); const client = fakeClient(mediaMap);
    client.downloadMedia = async () => { active++; peak = Math.max(peak, active); await new Promise(r => setTimeout(r, 25)); active--; return Buffer.from('x'); }; clients.set('acct1', client);
    MediaDownloader.intervalId = { fake: true }; await MediaDownloader._runCycle();
    assert.equal(MediaDownloader.activeDownloads.size, 2); await Promise.all([...MediaDownloader.activeDownloads.values()]);
    assert.equal(peak, 2); assert.equal([a,b,c].filter(x => x.mediaStatus === 'COMPLETED').length, 2);
    MediaDownloader.activeDownloads.clear();
  }));

  results.push(await test('FloodWait defers media retry and records account cooldown', async () => {
    reset(); const link = addLink({ telegramMessageId: 505 }); await MediaDownloader._markGroupFailed(link, Object.assign(new Error('FLOOD_WAIT'), { floodWaitSeconds: 30 }), { accountId: 'acct1', attempt: 1 });
    assert.equal(link.mediaStatus, 'PENDING'); assert.ok(new Date(link.mediaDownloadNextAttemptAt).getTime() >= Date.now() + 29000); assert.ok(TelegramRateLimitManager.getRemainingSeconds('acct1') > 0);
  }));

  results.push(await test('startup recovery requeues interrupted processing records', async () => {
    reset(); const link = addLink({ telegramMessageId: 606, mediaDownloadAttempts: 1 }); const recovered = await MediaDownloader.recoverProcessingRecords({ startup: true });
    assert.equal(recovered, 1); assert.equal(link.mediaStatus, 'PENDING'); assert.equal(link.mediaDownloadStartedAt, null);
  }));

  results.push(await test('retry exhaustion marks interrupted media as failed', async () => {
    reset(); const link = addLink({ telegramMessageId: 607, mediaDownloadAttempts: 2 }); await MediaDownloader.recoverProcessingRecords({ startup: true });
    assert.equal(link.mediaStatus, 'FAILED');
  }));

  results.push(await test('two destination tasks both send the completed media', async () => {
    reset(); const link = addLink({ telegramMessageId: 707, mediaStatus: 'COMPLETED', mediaId: 'phase34-existing' }); fs.writeFileSync(path.join(mediaDir, 'phase34-existing.jpg'), 'img');
    const client = fakeClient(); clients.set('acct1', client);
    for (const destinationChannelId of ['-100dest1','-100dest2']) tasks.push({ _id: `task-${sequence++}`, linkId: link._id, destinationChannelId, broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } });
    await BroadcastWorker.processTasks(); assert.equal(client.sent.length, 2); assert.ok(client.sent.every(x => x.type === 'file')); assert.ok(tasks.every(x => x.status === 'COMPLETED'));
  }));

  results.push(await test('failed media uses text-only broadcast fallback', async () => {
    reset(); const link = addLink({ telegramMessageId: 808, mediaStatus: 'FAILED', mediaId: 'error - simulated' }); const client = fakeClient(); clients.set('acct1', client);
    tasks.push({ _id: 'task-text', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } });
    await BroadcastWorker.processTasks(); assert.equal(client.sent.length, 1); assert.equal(client.sent[0].type, 'text');
  }));

  results.push(await test('download failure retries once and then becomes terminal', async () => {
    reset(); const link = addLink({ telegramMessageId: 1001, mediaDownloadAttempts: 1 }); const client = fakeClient(new Map([[1001, { date: new Date(), media: { ...mediaPhoto(), fail: true } }]])); clients.set('acct1', client);
    await MediaDownloader._downloadGroup(link); assert.equal(link.mediaStatus, 'PENDING'); assert.ok(link.mediaDownloadNextAttemptAt);
    link.mediaStatus = 'PROCESSING'; link.mediaDownloadAttempts = 2; await MediaDownloader._downloadGroup(link); assert.equal(link.mediaStatus, 'FAILED');
  }));

  results.push(await test('existing completed file is reused after interrupted DB update', async () => {
    reset(); const link = addLink({ telegramMessageId: 1101 }); const date = new Date('2026-02-03T04:05:06Z'); const mediaId = '20260203-040506-11-1101-001'; fs.writeFileSync(path.join(mediaDir, `${mediaId}.jpg`), 'already-written');
    const client = fakeClient(new Map([[1101, { date, media: mediaPhoto() }]])); client.downloadMedia = async () => { throw new Error('should not redownload'); }; clients.set('acct1', client);
    await MediaDownloader._downloadGroup(link); assert.equal(link.mediaStatus, 'COMPLETED'); assert.equal(fs.readFileSync(path.join(mediaDir, `${mediaId}.jpg`), 'utf8'), 'already-written');
  }));

  results.push(await test('processing media beyond wait deadline broadcasts text only', async () => {
    reset(); config.broadcastMediaWaitTimeoutSeconds = 1; const link = addLink({ telegramMessageId: 1201, mediaStatus: 'PROCESSING', mediaDownloadStartedAt: new Date(Date.now() - 5000) }); const client = fakeClient(); clients.set('acct1', client);
    tasks.push({ _id: 'task-timeout', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } });
    await BroadcastWorker.processTasks(); assert.equal(client.sent[0].type, 'text');
  }));

  results.push(await test('pending media defers broadcast until download starts', async () => {
    reset(); const link = addLink({ telegramMessageId: 1202, mediaStatus: 'PENDING', mediaDownloadStartedAt: null }); const client = fakeClient(); clients.set('acct1', client);
    const task = { _id: 'task-pending', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } }; tasks.push(task);
    await BroadcastWorker.processTasks(); assert.equal(task.status, 'QUEUED'); assert.equal(client.sent.length, 0);
  }));

  results.push(await test('monitoring creates separate pending links from a media message', async () => {
    reset(); config.mediaDownloadEnabled = true; config.converters = [{ providerId: 'terabox', matchKeywords: ['terabox'] }]; let starts = 0; ClientManager.startMediaDownloader = async () => { starts++; };
    const MonitoringModule = require('../src/modules/monitoring/MonitoringModule');
    await MonitoringModule.processMessage({ id: 1301, message: 'https://terabox.com/s/one https://terabox.com/s/two', date: 1770000000, media: mediaPhoto(), peerId: { className: 'PeerChannel', channelId: { toString: () => '11' } }, chat: { title: 'Source' } }, 'acct1', { telegramChannelId: '-10011', title: 'Source' });
    assert.equal(messages.length, 1); assert.equal(links.length, 2); assert.ok(links.every(x => x.mediaStatus === 'PENDING')); assert.equal(starts, 1);
  }));

  results.push(await test('conversion and broadcast-task creator idle cycles run without errors', async () => {
    reset(); const BatchBuilder = require('../src/modules/conversion/BatchBuilder'); const BroadcastTaskCreator = require('../src/modules/broadcast/BroadcastTaskCreator');
    await BatchBuilder.buildBatch(); await BroadcastTaskCreator.createTasks(); assert.equal(tasks.length, 0);
  }));

  results.push(await test('system summary reads queue counts and process diagnostics', async () => {
    reset(); const SystemSummaryWorker = require('../src/modules/diagnostics/SystemSummaryWorker'); const summary = await SystemSummaryWorker.buildSummary(new Date());
    assert.equal(summary.accounts.enabled, 1); assert.equal(summary.media.pending, 0); assert.equal(summary.broadcast.queued, 0); assert.ok(summary.system.memoryMb);
  }));

  results.push(await test('media cleanup worker safely no-ops below its thresholds', async () => {
    reset(); const MediaCleanupWorker = require('../src/modules/media/MediaCleanupWorker'); await MediaCleanupWorker.cleanup();
    assert.ok(true);
  }));

  results.push(await test('deletion worker deletes due messages and completes task', async () => {
    reset(); const DeletionWorker = require('../src/modules/broadcast/DeletionWorker'); let deleted = 0; const client = fakeClient(); client.deleteMessages = async () => { deleted++; }; clients.set('acct1', client);
    const row = { _id: 'del-1', status: 'PENDING', deleteAfter: new Date(0), broadcasterAccountId: 'acct1', destinationChannelId: '-100dest1', messageIdToDelete: 55, async save(){ return this; } }; deletions.push(row);
    await DeletionWorker.processTasks(); assert.equal(deleted, 1); assert.equal(row.status, 'COMPLETED');
  }));

  results.push(await test('FloodWait broadcast task is requeued instead of failed', async () => {
    reset(); const link = addLink({ telegramMessageId: 909, mediaStatus: 'NOT_REQUIRED', mediaId: 'noMedia' }); const client = fakeClient(); client.sendMessage = async () => { throw Object.assign(new Error('FLOOD_WAIT'), { floodWaitSeconds: 25 }); }; clients.set('acct1', client);
    const task = { _id: 'task-flood', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } }; tasks.push(task);
    await BroadcastWorker.processTasks(); assert.equal(task.status, 'QUEUED'); assert.ok(task.scheduledAt.getTime() >= Date.now() + 24000); assert.ok(TelegramRateLimitManager.getRemainingSeconds('acct1') > 0);
  }));

  results.push(await test('global hourly broadcast limit defers tasks without sending', async () => {
    reset(); config.broadcastLimits = { maxPerHour: 1 };
    const now = new Date();
    tasks.push({ _id: 'done-global', destinationChannelId: '-100other', broadcasterAccountId: 'acct1', status: 'COMPLETED', completedAt: now, async save(){ return this; } });
    const link = addLink({ mediaStatus: 'NOT_REQUIRED', mediaId: 'noMedia' });
    const client = fakeClient(); clients.set('acct1', client);
    const task = { _id: 'task-global-limit', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } };
    tasks.push(task);
    await BroadcastWorker.processTasks();
    assert.equal(client.sent.length, 0); assert.equal(task.status, 'QUEUED');
    assert.match(task.errorMessage, /global.*hourly limit/i);
    assert.ok(task.scheduledAt > now);
  }));

  results.push(await test('account and destination broadcast limits are independently enforced', async () => {
    reset(); enabledAccounts[0].broadcastLimits = { maxPerDay: 1 };
    destinationChannels[0].broadcastLimits = { maxPerHour: 1 };
    const now = new Date();
    tasks.push({ _id: 'done-account', destinationChannelId: '-100elsewhere', broadcasterAccountId: 'acct1', status: 'COMPLETED', completedAt: now, async save(){ return this; } });
    const link = addLink({ mediaStatus: 'NOT_REQUIRED', mediaId: 'noMedia' });
    const client = fakeClient(); clients.set('acct1', client);
    const task = { _id: 'task-account-limit', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } };
    tasks.push(task);
    await BroadcastWorker.processTasks();
    assert.equal(client.sent.length, 0); assert.equal(task.status, 'QUEUED');
    assert.match(task.errorMessage, /account acct1.*daily limit/i);
  }));

  results.push(await test('destination-channel hourly broadcast limit is enforced', async () => {
    reset(); destinationChannels[0].broadcastLimits = { maxPerHour: 1 };
    const now = new Date();
    tasks.push({ _id: 'done-destination', destinationChannelId: '-100dest1', broadcasterAccountId: 'other-account', status: 'COMPLETED', completedAt: now, async save(){ return this; } });
    const link = addLink({ mediaStatus: 'NOT_REQUIRED', mediaId: 'noMedia' });
    const client = fakeClient(); clients.set('acct1', client);
    const task = { _id: 'task-destination-limit', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } };
    tasks.push(task);
    await BroadcastWorker.processTasks();
    assert.equal(client.sent.length, 0); assert.equal(task.status, 'QUEUED');
    assert.match(task.errorMessage, /destination .*hourly limit/i);
  }));

  results.push(await test('minimum gap limit defers until the configured gap expires', async () => {
    reset(); config.broadcastLimits = { minGapMinutes: 10 };
    const completedAt = new Date(Date.now() - 5 * 60 * 1000);
    tasks.push({ _id: 'done-gap', destinationChannelId: '-100old', broadcasterAccountId: 'old-account', status: 'COMPLETED', completedAt, async save(){ return this; } });
    const link = addLink({ mediaStatus: 'NOT_REQUIRED', mediaId: 'noMedia' });
    const client = fakeClient(); clients.set('acct1', client);
    const task = { _id: 'task-gap', linkId: link._id, destinationChannelId: '-100dest1', broadcasterAccountId: 'acct1', status: 'QUEUED', scheduledAt: new Date(0), async save(){ return this; } };
    tasks.push(task);
    await BroadcastWorker.processTasks();
    assert.equal(client.sent.length, 0); assert.equal(task.status, 'QUEUED');
    assert.equal(task.scheduledAt.getTime(), completedAt.getTime() + 10 * 60 * 1000);
    assert.match(task.errorMessage, /global.*minimum gap/i);
  }));

  console.log(`\nPhase 3/4 test result: ${results.filter(Boolean).length}/${results.length} passed.`);
  cleanupTestMedia();
  Module._load = originalLoad;
  process.exitCode = results.every(Boolean) ? 0 : 1;
}
main().catch((error) => { Module._load = originalLoad; console.error(error); process.exitCode = 1; });
