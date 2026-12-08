# Developer Guide

## Architecture at a glance

The project is a single-process Node.js application using MongoDB/Mongoose and Telegram clients from the `telegram` package. Configuration is loaded once at startup by `ConfigManager`.

### Startup sequence

`src/cli/index.js`:
1. Loads `.env` and JSON configuration.
2. Initializes logging and connects MongoDB.
3. Connects enabled Telegram accounts and attaches listeners.
4. Runs configured history synchronization.
5. Starts media download processing when pending records exist.
6. Starts conversion, broadcast task creation, broadcast sending, deletion, cleanup and diagnostics workers.
7. Handles SIGINT/SIGTERM graceful shutdown.

### Main data flow

```text
Telegram source channel
  -> ListenerManager / EventRouter
  -> MonitoringModule
  -> Link records
  -> BatchBuilder
  -> ConverterSender -> converter bot
  -> ConverterListener
  -> Link.conversionStatus = COMPLETED
  -> BroadcastTaskCreator
  -> BroadcastTask records
  -> BroadcastWorker
  -> Telegram destination channel
  -> optional DeletionTask
  -> DeletionWorker
```

Media downloading is a parallel branch: MonitoringModule creates pending media state, MediaDownloader downloads the media, and BroadcastWorker waits for media completion or applies the configured text-only fallback.

## Important modules

| Area | Main files | Responsibility |
|---|---|---|
| Configuration | `src/core/config/ConfigManager.js`, `src/config/*.json` | Loads application/account/channel/provider settings |
| Telegram lifecycle | `src/core/telegram/` | Sessions, client creation, account connections, FloodWait coordination and listeners |
| Monitoring | `src/modules/monitoring/` | Source message processing, URL extraction and normalization |
| Conversion | `src/modules/conversion/` | Batches links, sends converter requests, receives converted URLs |
| Media | `src/modules/media/` | Download scheduling, retries, recovery and cleanup |
| Broadcasting | `src/modules/broadcast/` | Task creation, rate/limit checks, sending and deletion |
| Diagnostics | `src/modules/diagnostics/` | Periodic system summary |
| Persistence | `src/models/` | Mongoose schemas for links, messages, batches and tasks |

## Broadcast task lifecycle

`BroadcastTaskCreator` finds converted links whose `broadcastStatus` is `NOT_CREATED`. It applies source `broadcastTo` routing and destination `allowedProviders`, then creates one queued task per eligible destination. The destination's `ownerAccountId` is used as broadcaster account when present; otherwise the first enabled broadcasting account is selected.

`BroadcastWorker` loads due queued tasks, respects the shared account FloodWait cooldown, checks `BroadcastRulesChecker`, handles media state, sends the message, marks the task completed, updates the Link and optionally creates a deletion task.

### Broadcasting limits

`src/modules/broadcast/BroadcastRulesChecker.js` independently checks global, account and destination scopes. It queries completed tasks in rolling windows and computes the next eligible time when a quota is reached. Config is read from:
- `ConfigManager.appConfig.broadcastLimits`
- The matching account's `broadcastLimits`
- The matching destination's `broadcastLimits`

When changing this code, preserve the invariant that a blocked task returns to `QUEUED`, clears `startedAt`, and gets a future `scheduledAt`. Do not mark quota-deferred tasks failed.

## Persistence and state

- `Link` is the source/content workflow record. It tracks media, conversion and broadcast state.
- `BroadcastTask` is one delivery attempt/work item for one destination.
- `ConversionBatch` tracks converter-bot requests.
- `DeletionTask` tracks optional deletion of a sent destination message.
- `Message` is the source-message cache.

Do not use `Message.mediaId` as the authoritative media download state. `Link.mediaStatus` and its related timestamps/attempt fields are authoritative.

## Safe feature-development rules

1. Read the current worker, model and config usage before changing a feature. Old design notes may describe features that were never implemented.
2. Preserve existing status transitions and retry semantics.
3. Keep Telegram API calls behind the existing `ClientManager` clients.
4. Reuse `TelegramRateLimitManager` for account-level FloodWait cooldown coordination.
5. Keep task scheduling persistent in MongoDB (`scheduledAt`/retry timestamps); do not replace it with only in-memory timers.
6. Make config optional and backward-compatible where possible. Document defaults and units.
7. Add deterministic tests using the existing fake model/client harness.
8. Run syntax checks, JSON validation and the test suite.
9. Do not test sending/deletion against production channels until a disposable test setup is ready.

## Tests and verification

```bash
npm run test:phase3-4
find src test -name '*.js' -print0 | xargs -0 -n1 node --check
node -e "for (const f of ['package.json','src/config/config.json','src/config/accounts.json','src/config/source-channels.json','src/config/destination-channels.json','src/config/providers.json']) JSON.parse(require('fs').readFileSync(f,'utf8')); console.log('JSON OK')"
```

The test harness is simulated. Live acceptance still requires a disposable MongoDB database, authorized test Telegram account, converter bot and test channels.

## Known operational boundaries

- One process per database: task claiming and broadcast quota reservation are not distributed/atomic across multiple app instances.
- Telegram permissions, actual FloodWait behavior and converter bot round trips require live acceptance tests.
- Config changes require an application restart.
- Never commit `.env`, Telegram sessions, private logs or production media.


## Logging and diagnostics

`src/core/logging/Logger.js` captures console output into one file per application execution. Log retention is controlled by `deleteLogFilesAfterDays`. Use `logLevel: "debug"` when investigating routine worker deferrals; configured broadcast-limit deferrals are aggregated per worker cycle and emitted only at debug level to avoid production log noise.

`src/modules/diagnostics/SystemSummaryWorker.js` writes a separate per-execution summary file. `overwriteSummaryLogs` controls whether each interval replaces the previous snapshot (`true`) or appends a history (`false`). The summary reports application `StartTime`, `CurrentTime`, and elapsed running minutes.
