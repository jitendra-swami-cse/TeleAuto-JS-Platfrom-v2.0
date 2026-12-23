# `src/config/config.json`

## Purpose

Application-wide settings. Loaded by `ConfigManager.loadAll()` and consumed by conversion, broadcasting, media, history sync, logging, deletion and diagnostics modules.

**Changes take effect after restarting TeleAuto.** The current application does not hot-reload this file.

## Settings reference

| Setting | Current value | Used by | What changing it does / limitations |
|---|---:|---|---|
| `batchSize` | `10` | `BatchBuilder.buildBatch()` | Number of pending links from the same provider required to create a conversion batch. The builder does not send a partial batch. If there are 9 pending links and this is 10, they wait until another matching link arrives. |
| `pollInterval` | `15` seconds | `BatchBuilder`, `BroadcastTaskCreator`, `BroadcastWorker` | Poll interval for these three workers. Lower values make them notice work sooner but increase MongoDB polling. It does not control media polling, deletion polling, cleanup or the dashboard. |
| `conversionTimeoutSeconds` | `300` | **No current consumer found** | Present in JSON but no source file reads it. Changing it currently has no effect. A real converter-response timeout/recovery mechanism must be implemented before this setting can work. |
| `messageCacheLimit` | `1000` | `models/Message.js` | Used as the maximum document count for the MongoDB capped `Message` collection; the schema also specifies an approximately 50 MB size cap. The value is read when the model/schema is loaded. Changing it may not resize an already-created capped collection automatically; a database migration/collection recreation may be required. |
| `historySyncEnabled` | `true` | `HistorySyncModule.syncAll()` | Global history-sync switch. `false` skips all history sync at startup, regardless of per-channel settings. History sync runs during startup, not continuously. |
| `historySyncDefaultLimit` | `100` | `HistorySyncModule.syncChannel()` | Fallback maximum number of historical messages to inspect when a source channel has no truthy `historySyncLimit`. A channel-specific positive value takes precedence. Because the code uses `||`, `0` does not mean zero messages; use `historySyncEnabled: false` on that source to disable it. |
| `mediaDownloadEnabled` | `true` | `MonitoringModule.processMessage()` | Global master switch for downloading message attachments. `false` causes new matching messages with media to be recorded as not requiring download. It takes precedence over the source-channel setting. It does not delete media already downloaded or automatically cancel already-pending jobs. |
| `autoDeletionCheckIntervalMinutes` | `60` | `DeletionWorker.start()` | How often the deletion worker polls for due deletion tasks. It also runs once about 5 seconds after startup. A long interval can make deletion late by nearly that interval; it does not change each message's scheduled deletion time. |
| `converters` | two entries | `MonitoringModule`, `ConverterSender`, `ConverterListener`, `EventRouter` | Defines provider matching and the bot/account used for conversion. Each entry uses `providerId`, `matchKeywords`, `botUsername`, `accountId`. `matchKeywords` are substring checks against the raw URL, not strict domain matching. The `providerId` must match the IDs used by provider normalization and link records. The referenced account must be enabled and connected; `conversionEnabled` is not currently enforced. |
| `mediaDownloadConcurrency` | `1` | `MediaDownloader.getConcurrency()` | Maximum simultaneous media-group downloads across the application process. Increasing it can improve throughput but also increases Telegram API activity, memory, disk I/O and FloodWait risk. Values below 1 or invalid values fall back to 1. |
| `mediaDownloadPollIntervalSeconds` | `5` | `MediaDownloader` | Poll frequency while the demand-driven downloader is active. It stops polling when no pending/processing media remains. This is separate from `pollInterval`. |
| `mediaMaxAttempts` | `2` | `MediaDownloader` | Maximum download attempts. Values below 1 or invalid values fall back to 2. FloodWait handling may defer work according to the server-requested wait. |
| `mediaProcessingTimeoutSeconds` | `900` | `MediaDownloader` | Age threshold used to recover stale `PROCESSING` media records. At startup, records left processing by a previous process are recovered. During operation, stale processing work can be made eligible for retry. This is not a hard timeout that forcibly kills a live network request. |
| `mediaRetryDelaySeconds` | `15` | `MediaDownloader` | Base retry delay for ordinary download errors; the implementation multiplies it by the attempt number. FloodWait uses the Telegram-provided wait instead. |
| `broadcastMediaWaitTimeoutSeconds` | `240` | `BroadcastWorker` | Maximum wait after a downloader has actually claimed/started a media item before the broadcaster falls back to sending text only. The deadline is anchored to `mediaDownloadStartedAt`, not the time the broadcast task first entered the queue. |
| `mediaShutdownWaitTimeoutSeconds` | `30` | `MediaDownloader.stop()` | Maximum time graceful shutdown waits for active downloads. If the limit is reached, remaining processing records are expected to be recovered on the next startup. |
| `logDirectory` | `logs` | `Logger`, `SystemSummaryWorker` | Directory for execution logs and system-summary files. Relative paths are resolved from the project root. |
| `logLevel` | `info` | `Logger` / Winston | Minimum severity written to the execution log. `debug` is most verbose; `info` is a practical production default; `warn` and `error` are progressively quieter. This is a severity threshold, not a developer/production mode switch. The live dashboard is a separate presentation layer. |
| `systemSummaryIntervalMinutes` | `5` | Updated `SystemSummaryWorker` | Interval for summary-file snapshots and the reporting window. It does not control the live dashboard redraw or database metric refresh. |
| `broadcastLimits` | `{}` | `BroadcastRulesChecker` | Global broadcast limits applying across all accounts and all destinations. Empty object means no global quota is imposed. See the scope example below. |
| `deleteLogFilesAfterDays` | `5` | `Logger` | Retention period for matching dated execution and summary log files. Cleanup is best-effort and runs at startup and periodically. `0` makes the cutoff immediate, so do not use it unless immediate deletion is intended. |
| `overwriteSummaryLogs` | `true` | Updated `SystemSummaryWorker` | `true` rewrites the current run's summary file on each snapshot; `false` appends snapshots. It does not control the separate execution log. |
| `systemSummaryDashboardRefreshSeconds` | `1` | Updated `SystemSummaryWorker` | How often the terminal dashboard is redrawn. This is a display refresh; it does not mean MongoDB is queried every second. Invalid/non-positive values fall back to 1 second. |
| `systemSummaryDataRefreshSeconds` | `5` | Updated `SystemSummaryWorker` | How often the dashboard's cached database metrics are refreshed. A lower value increases query frequency. Invalid/non-positive values fall back to 5 seconds. |

## Global vs local broadcast limits

Example configuration:

```json
"broadcastLimits": {
  "maxPerHour": 20,
  "maxPerDay": 100,
  "minGapMinutes": 2
}
```

The global scope is checked for every task, regardless of the sender account or destination. Account and destination scopes are checked independently as well.

Suppose the same broadcast task has these values:

| Scope | `maxPerHour` |
|---|---:|
| Global (`config.json`) | 20 |
| Account (`accounts.json`) | 12 |
| Destination (`destination-channels.json`) | 15 |

The effective hourly ceiling for that task is **12 per hour**, because all three scopes must allow it. If the global value were 8, the effective ceiling would be 8 even though the account allows 12. If the destination value were 5, the effective ceiling would be 5.

The same independent comparison applies to `maxPerDay` and `minGapMinutes`. A missing, null, zero or negative value is treated as no limit for that one metric at that one scope. The code checks each configured scope; it does not merge the objects into one setting.

Limits count only `BroadcastTask` records with status `COMPLETED` and their `completedAt` timestamps. Hour and day are rolling windows of 60 minutes and 24 hours, not calendar periods. Failed/queued/processing tasks do not consume quota. This application-side limiter is not a guarantee against Telegram FloodWait or a substitute for Telegram policy compliance.

## Logging configuration examples

Development / troubleshooting:

```json
"logLevel": "debug"
```

Normal production operation:

```json
"logLevel": "info"
```

`debug` does not automatically make the whole application a development build; it only lowers the logging threshold. The updated dashboard separately displays a concise recent-log view.

## Current limitations to be aware of

- `conversionTimeoutSeconds` is currently unused.
- `pollInterval` controls three polling workers only, not every worker.
- Settings are loaded once; editing this file while TeleAuto is running does not change active timers or existing module state.
- `messageCacheLimit` is part of a capped collection schema. Existing MongoDB collection sizing may require a migration to change safely.
- Broadcast limits are checked before sending but are not reserved atomically. The current single-process design should not be scaled to multiple TeleAuto instances against the same database without distributed claiming/quota reservation.
