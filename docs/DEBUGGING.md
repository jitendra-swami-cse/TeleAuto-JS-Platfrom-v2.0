# Debugging and Maintenance Guide

## First checks

1. Confirm MongoDB is reachable and `MONGODB_URI` is correct.
2. Confirm every enabled account has a valid session file in `storage/sessions/`.
3. Confirm the account is authorized and can access its configured source/destination channels and converter bot.
4. Validate all JSON files.
5. Inspect the latest file under `logs/`.
6. Read the periodic system summary for worker state and queue counts.

## Logs

The application redirects console output to daily rotating logs after configuration is loaded. `logDirectory`, `logLevel` and `logRetentionDays` are configured in `src/config/config.json`. Never share logs without reviewing them for phone numbers, channel identifiers, URLs, private message content or other sensitive data.

## Queue diagnosis

| Symptom | Inspect |
|---|---|
| No source links appear | Account `monitoringEnabled`, source channel config, ListenerManager, MonitoringModule, provider `matchKeywords` |
| Links remain pending conversion | `batchSize`, provider IDs, BatchBuilder, converter account, bot username and converter response listener |
| Links converted but no broadcast tasks | Link `conversionStatus` / `broadcastStatus`, source `broadcastTo`, destination `allowedProviders`, BroadcastTaskCreator logs |
| Broadcast tasks remain queued | `scheduledAt`, account FloodWait cooldown, `broadcastLimits`, media state and BroadcastWorker logs |
| Broadcast task fails | `errorMessage`, Telegram account connectivity, destination permissions and send error |
| Media remains pending/processing | Link media status, attempt count, next-attempt time, media downloader logs, media directory and configured account access |
| Deletion does not happen | DeletionTask status/deleteAfter, account cooldown, deletion permissions and DeletionWorker logs |

## Broadcast-limit diagnosis

For a queued task, inspect:
- `status` — should be `QUEUED` while waiting for a quota.
- `scheduledAt` — expected next eligible time.
- `errorMessage` — names the blocked scope and limit.
- Completed `BroadcastTask` records in the preceding rolling hour/day for the applicable global, account and destination scope.

A quota-deferred task is not a failed task. Do not manually mark it completed. If the configuration is changed, restart the app and allow the queued task to be reconsidered at its scheduled time. To make it eligible sooner after a limit has been raised, an operator may adjust its `scheduledAt` in MongoDB only if they understand the task state and have backed up the database.

## VS Code debugging

The repository includes `.vscode/launch.json` and `scripts/debug-worker.js`. Use the existing launch profiles to debug monitoring, media, conversion, task creation, broadcast and other workers. Set breakpoints in the module responsible for the symptom.

Safety:
- Debugger profiles can perform real Telegram actions.
- Do not run a debugger and `npm start` simultaneously against the same database.
- Use disposable test accounts, test channels and a separate test database.
- The `all` profile can send messages, delete messages and clean media depending on worker state.

## Test suite

Run:

```bash
npm run test:phase3-4
```

The tests replace MongoDB models and Telegram clients with fakes. They verify worker logic and scheduling, not real Telegram permissions or external bot behavior. A passing suite is not a substitute for a live acceptance test.

## Before reporting a bug

Collect (after redaction):
- Exact reproduction steps and approximate time.
- Relevant worker log lines.
- Relevant document status fields (remove private URLs and identifiers).
- Effective config values (remove credentials).
- Test command and result.
