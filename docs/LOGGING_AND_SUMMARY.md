# Logging and System Summary

## Time zone and timestamp format

All TeleAuto execution logs, terminal dashboard timestamps, summary timestamps, and displayed retry times use the fixed `Asia/Kolkata` time zone (IST, UTC+05:30). The timestamp format is:

`HH:mm:ss dd-mm-yyyy`

Example:

`15:13:52 08-12-2026 [INFO] [BroadcastWorker] Deferred 7 task(s) this cycle.`

The time zone is explicit and does not depend on the computer's configured local time zone. Log filenames use `dd-mm-yyyy HH-mm-ss` so they remain filesystem-safe.

## Execution log files

TeleAuto creates a separate execution log whenever the application starts. Files are written under `logDirectory` (default: `logs`). Each line is timestamped in IST. The log level is controlled by `logLevel` (`debug`, `info`, `warn`, or `error`).

Recommended normal operation:

- Use `info` for normal operation and production.
- Use `debug` temporarily when investigating worker decisions.
- When `logLevel` is `debug`, detailed debug decisions are written to the execution log file; debug lines are not copied into the live terminal dashboard.
- Warnings and errors remain visible in the dashboard's recent-log area.

The logger retains the most recent 100 non-debug log lines in memory. The dashboard displays only the latest five. This buffer is for display only; the execution log file remains the durable log record.

## Live terminal dashboard

When TeleAuto runs in an interactive terminal, the system summary is rendered as a fixed dashboard and refreshed in place. It does not print a new full summary every second. The dashboard shows:

- Fixed process start time and continuously changing current time.
- Process RSS memory and uptime.
- Connected and disconnected Telegram accounts.
- Worker lifecycle/scheduler state.
- Current media, conversion, broadcast, and deletion queue counts.
- Link and task activity since the last summary snapshot.
- FloodWait events since the last summary snapshot.
- The most recent error and the last five non-debug log lines.

The dashboard uses the terminal's alternate screen. On shutdown, the previous terminal screen is restored. When stdout is not an interactive terminal (for example, redirected to a file or a service manager), the dashboard is disabled and normal console output is retained. Set `TELEAUTO_DISABLE_DASHBOARD=1` to disable the dashboard manually.

### Refresh intervals

These are separate settings:

- `systemSummaryDashboardRefreshSeconds`: redraw frequency for the terminal dashboard. Default: `1` second.
- `systemSummaryDataRefreshSeconds`: database metric sampling frequency. Default: `5` seconds.
- `systemSummaryIntervalMinutes`: reporting window and summary-file snapshot interval. Default: `5` minutes.

The dashboard redraws every second, but database-backed queue counts are sampled every five seconds by default to avoid repeatedly querying MongoDB on every screen redraw. Uptime, current time, RSS, worker elapsed durations, countdowns, and recent log lines can change on each redraw.

## Worker status terminology

- `RUNNING`: the worker's polling loop is enabled or it is actively processing work.
- `IDLE`: a scheduled worker is healthy and waiting for its next configured run. The dashboard shows the next-run countdown.
- `STOPPED`: the worker's polling loop is not active. The media downloader normally stops when its queue is empty and starts again when pending media is detected.

The media downloader is demand-driven; it does not have a periodic restart countdown while stopped. Deletion and cleanup workers have scheduled next-run times.

## Broadcast deferral logging

Broadcast deferrals are summarized once per worker cycle. The terminal summary reports the total number deferred and a breakdown by configured limits, account cooldown, media wait, and Telegram FloodWait. Task IDs are not included in this terminal summary.

Detailed per-task decisions are available in the execution log only when `logLevel` is set to `debug`. Normal production operation should keep `logLevel` at `info`.

## Summary file

At startup, TeleAuto creates a separate file named:

`dd-mm-yyyy HH-mm-ss TeleAutoSystemSummary.log`

The first snapshot is written immediately. Subsequent snapshots are written every `systemSummaryIntervalMinutes` minutes. `overwriteSummaryLogs: true` (default) replaces the previous snapshot in the current execution's summary file. `false` appends snapshots.

The `Started at` timestamp is fixed for the process lifetime. `Current time` changes with each dashboard redraw or summary snapshot.

## Summary terminology

- `SYSTEM RSS`: resident set size, the physical RAM currently resident for the TeleAuto Node.js process.
- `Uptime`: elapsed time since the Node.js process started.
- `Interval`: the configured reporting window between summary-file snapshots; it is not the one-second dashboard refresh interval.
- `MONITORING`: links recorded since the previous summary snapshot.
- `CONVERSION Converted`: current count of Links whose conversion status is `COMPLETED`.
- `CONVERSION Sent` and `Completed`: current conversion-batch counts in those states.
- `BROADCAST` and `DELETION`: current task counts by status.
- `FloodWait events in interval`: Telegram FloodWait events observed since the previous summary snapshot.

## Retention

`deleteLogFilesAfterDays` controls retention for dated execution logs and system-summary logs. The default is `5`. Expired dated logs are removed at startup and periodically while the process is running. Both the current filename format and the previous filename format are recognized during cleanup. Other files in the logs directory are not removed.

Example:

```json
{
  "logDirectory": "logs",
  "logLevel": "info",
  "deleteLogFilesAfterDays": 5,
  "systemSummaryIntervalMinutes": 5,
  "systemSummaryDashboardRefreshSeconds": 1,
  "systemSummaryDataRefreshSeconds": 5,
  "overwriteSummaryLogs": true
}
```
