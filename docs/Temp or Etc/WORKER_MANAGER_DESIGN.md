# Worker lifecycle assessment and recommended Worker Manager

## Short answer

The suggestion is good. The current application starts several polling workers at startup and leaves them alive even when their queues are empty. A central Worker Manager that wakes a worker when relevant work appears, lets it drain eligible work, and then lets it become idle is a better fit for this queue-driven application.

I recommend **event-driven wake-ups plus a low-frequency reconciliation scan**, not a purely event-only design. The database must remain the durable source of truth; an in-memory event can be lost if the process crashes.

## What the current code actually does

The CLI (`src/cli/index.js`) currently:

1. Loads all configuration and connects enabled Telegram accounts.
2. Attaches Telegram new-message listeners.
3. Runs history sync once and waits for it to finish.
4. Starts the media downloader only if pending media exists.
5. Starts `BatchBuilder`, `BroadcastTaskCreator`, `BroadcastWorker`, `MediaCleanupWorker`, `DeletionWorker` and `SystemSummaryWorker`.

| Worker/module | Current lifecycle | Why it behaves this way |
|---|---|---|
| `MediaDownloader` | Demand-driven; starts when pending media exists and stops after pending, processing and active downloads reach zero. | This is already close to your requested model. It also has a poll timer while active to fill available concurrency slots and recover stale records. |
| `BatchBuilder` | Starts at application startup and polls every `pollInterval` seconds until shutdown. | Checks for enough pending links, retries an eligible `CREATED` batch, or waits if a batch is already active. It polls even when there is no conversion work. |
| `BroadcastTaskCreator` | Starts at startup and polls every `pollInterval` seconds until shutdown. | Looks for converted links that have not had broadcast tasks created. It remains active when no links are ready. |
| `BroadcastWorker` | Starts at startup and polls every `pollInterval` seconds until shutdown. | Looks for due `QUEUED` broadcast tasks. It remains active when no tasks are due. |
| `DeletionWorker` | Starts at startup, runs once after about 5 seconds, then polls every `autoDeletionCheckIntervalMinutes` until shutdown. | Looks for due `PENDING` deletion tasks. It may wake unnecessarily when no deletions are due; a long interval can also make deletion late. |
| `MediaCleanupWorker` | Starts at startup and polls every 5 minutes until shutdown. | Checks media directory thresholds and removes eligible archived media only when thresholds are exceeded. |
| `SystemSummaryWorker` (logging-upgrade ZIP) | Intentionally stays active for dashboard redraw, database metrics refresh and summary snapshots. | This is a monitoring/diagnostics service, not a queue processor. It has three timers: dashboard redraw, metric refresh and summary-file interval. |
| `MonitoringModule` | Event-driven; called by Telegram new-message events. | It is not a polling worker. Telegram client listeners must remain attached while monitoring is enabled. |
| `HistorySyncModule` | One-time startup operation; currently awaited before the background workers start. | It is a finite startup task, not a permanent worker. |

The `RUNNING` state of a polling worker currently means its interval is registered, not that it is actively processing a task. `isRunning` prevents overlapping executions, but does not stop the interval when the queue becomes empty.

## Why some workers stop and others do not

`MediaDownloader` has explicit queue-empty logic: after a cycle it checks pending records, processing records and active downloads; if all are zero, it clears its interval. The other queue workers have `start()` and `stop()` methods, but their `run()` methods do not clear their timers when there is no work. The CLI only calls their `stop()` methods during application shutdown.

This explains the current dashboard distinction: a stopped media poller can be normal when its queue is empty; other workers can show as running while idle because they are still polling.

## Recommended target design

### 1. Keep workers as modules, not separate OS processes

For this project, a worker can be an asynchronous module inside the existing Node.js process. It does not need to be forked into a child process. The Worker Manager controls whether its timer/processing loop is active. Telegram clients and their event listeners remain connected independently.

### 2. Use a durable queue + wake-up events

MongoDB remains the source of truth for work. When a module creates or changes a record, it signals the manager:

| Database change | Wake the worker |
|---|---|
| New `Link` becomes `conversionStatus: PENDING` | `BatchBuilder` |
| `ConversionBatch` is created or becomes retryable | `ConverterSender` / conversion worker |
| Converter response marks links `conversionStatus: COMPLETED` | `BroadcastTaskCreator` |
| New `BroadcastTask` is inserted as `QUEUED` | `BroadcastWorker` |
| New `DeletionTask` is inserted as `PENDING` | `DeletionWorker` |
| New media link becomes `mediaStatus: PENDING` | `MediaDownloader` |
| Media directory crosses cleanup thresholds / scheduled maintenance time arrives | `MediaCleanupWorker` |

The first implementation can use an in-process event emitter because all modules currently run in one Node process. If the app later moves to multiple processes or servers, use a durable event/outbox or MongoDB change streams (which require a replica set) and atomic database claiming.

### 3. Let a worker drain available work, then become idle

Recommended worker contract:

- `start()` / `wake(reason)`: idempotently ask the manager to run it.
- `runOnce()` or `processAvailableWork()`: process a bounded batch of currently eligible work.
- Continue draining while eligible work remains and configured concurrency permits.
- If no eligible work remains, clear its next-run timer and report `IDLE`.
- If work is deferred until a future time, schedule a timer for the earliest due time rather than polling every few seconds.
- `stop({ drain: true })`: stop accepting new work and wait for active operations within a configured shutdown deadline.

The manager must coalesce repeated wake-up events. Ten new links arriving together should not create ten concurrent `BatchBuilder` loops; they should set one pending wake-up while the worker is already running.

### 4. Preserve a reconciliation timer

Pure event-driven processing is fragile: a process may crash after writing a database record but before publishing the event. Therefore:

- Run one recovery/reconciliation scan at startup.
- Run a low-frequency safety scan (for example every 1–5 minutes) for eligible work that may have missed a wake-up.
- Use exact due timestamps (`scheduledAt`, `retryAt`, `deleteAfter`, `mediaDownloadNextAttemptAt`) to schedule the next wake-up.
- Do not use frequent polling as the primary trigger.

The reconciliation frequency should be configurable and should not replace queue-specific due-time scheduling.

### 5. Worker state model

Use distinct states in diagnostics:

- `STOPPED`: worker has been disabled or shut down.
- `IDLE`: worker is enabled but has no active operation and no immediate timer.
- `SCHEDULED`: waiting for a known future due time.
- `RUNNING`: actively processing work.
- `DRAINING`: shutdown requested; finishing in-flight work.
- `ERROR`: last execution failed; worker remains eligible for a controlled retry.

This is more accurate than treating an installed `setInterval` as `RUNNING`.

## Worker-by-worker recommendation

### Conversion (`BatchBuilder`)

Wake when a new pending link is stored. It should create a batch only when a provider has at least `batchSize` pending links, as it does now. If fewer than `batchSize` links exist, the worker can return to `IDLE`; a new link will wake it again. Consider adding an optional `batchMaxWaitSeconds` so low-volume providers can flush a partial batch after waiting, if the converter bot accepts partial batches. This is a product decision, not something the current code does.

The active-batch rule must remain enforced. Also add a real timeout/recovery path for batches left in `SENT`; `conversionTimeoutSeconds` currently has no implementation and a `SENT` batch can block the single-active-batch pipeline.

### Broadcast task creation

Wake when a link becomes conversion-completed. Create all eligible destination tasks and return to `IDLE` when no unprocessed converted links remain. Add idempotent task creation/unique indexes before relying on retries; otherwise a crash between task insertion and updating the Link can create duplicates.

### Broadcast sending

Wake when tasks are created or become due. Process due tasks in bounded batches. If all remaining tasks are deferred by quotas/FloodWait/media wait, schedule the next wake at the earliest `scheduledAt` or cooldown release rather than polling every `pollInterval`.

Before event-driven conversion, fix/confirm task claim safety: the current worker reads queued tasks and then marks them `PROCESSING`; a future multi-instance design needs an atomic claim/lease to avoid two workers sending the same task. Also add stale `PROCESSING` recovery with duplicate-send protection.

### Deletion

Wake when a deletion task is created. Find the earliest `deleteAfter` and set one timer for that time. After processing due tasks, schedule the next earliest task. On startup, scan pending deletion records and schedule the earliest one. Keep a reconciliation timer in case a wake-up is lost.

### Media downloader

Keep its current demand-driven pattern, but make it use the same manager interface as other workers. A new pending media record wakes it; it runs until concurrency is full or no eligible media remains. A completed/failed download should wake the scheduler again to fill the next slot immediately instead of waiting for the next polling tick.

### Media cleanup

Cleanup is maintenance work, not a high-priority queue. Keep a low-frequency scheduled run (e.g. every 5–15 minutes) or wake it when disk thresholds are crossed. The current thresholds are hard-coded in `MediaCleanupWorker` (1,000 files and 1 GB), not configurable in the JSON files.

### System summary / dashboard

Keep this service running while TeleAuto is active. It is expected to refresh periodically. Its timers are not equivalent to queue-worker polling and should not be removed by the queue Worker Manager. It should report actual worker states (`IDLE`, `SCHEDULED`, `RUNNING`, etc.), not merely whether an interval ID exists.

### Monitoring and history sync

Monitoring is driven by Telegram events; do not stop the Telegram listeners just because queue workers are idle. History sync is currently a finite startup task. If you later add manual/on-demand history sync, the manager can start it for the selected channel and stop it after completion.

## Important engineering safeguards before implementing the manager

1. **Single-flight execution:** one worker instance must never run two overlapping cycles.
2. **Durable task state:** MongoDB records, not in-memory queues, determine what work remains.
3. **Atomic claiming / leases:** use atomic `findOneAndUpdate` or an equivalent claim protocol before processing tasks, especially before any multi-instance deployment.
4. **Idempotency:** task creation and event publication must tolerate retries and process crashes.
5. **Delayed work:** schedule the earliest due timestamp; do not spin or poll continuously while all work is deferred.
6. **Graceful shutdown:** stop new claims, drain active Telegram requests within a deadline, then disconnect clients and MongoDB.
7. **Error backoff:** repeated failures must not create a tight retry loop.
8. **Observability:** expose state, current task count, next wake time, last start/end, last error and active concurrency.
9. **Configuration validation:** validate JSON with Joi or another schema before starting workers; fail fast on invalid IDs, types, limits and missing account references.
10. **One-instance limitation:** the current app does not implement distributed locks/quota reservations. A Worker Manager inside one Node process does not by itself make multi-instance execution safe.

## Recommended implementation sequence

1. First correct configuration validation and account/destination assignment checks.
2. Refactor each polling worker so its core work is callable as `processAvailableWork()` without owning a permanent `setInterval`.
3. Introduce a `WorkerManager` with idempotent `wake()`, single-flight execution, next-due scheduling, state reporting and graceful shutdown.
4. Publish wake-up events after database state changes.
5. Add startup recovery and low-frequency reconciliation.
6. Add atomic task claiming, idempotency and stale-task recovery before considering multiple app instances.
7. Update the dashboard to show `IDLE`, `SCHEDULED`, `RUNNING`, `DRAINING` and `STOPPED` with the next wake time.

## Recommendation

Implement this, but do it incrementally. Do not simply delete all intervals and depend only on events. The best balance for TeleAuto is **event-driven immediate wake-up + database-backed due-time scheduling + infrequent reconciliation**. This reduces unnecessary polling and makes idle workers genuinely idle while preserving recovery after restarts and missed events.
