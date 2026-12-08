# Logging and System Summary

## Execution log files

TeleAuto creates a separate execution log whenever the application starts. Files are written under `logDirectory` (default: `logs`). The normal filename is:

`YYYY-MM-DD HH-mm.log`

If another execution has already used that minute's filename, a seconds suffix is added so the new execution never overwrites the previous one.

Each line uses local server time in this format:

`YYYY-MM-DD HH-mm-ss [INFO] message`

The log level is controlled by `logLevel` (`debug`, `info`, `warn`, or `error`). Normal production use should generally keep `info`. Set it to `debug` temporarily when investigating routine worker decisions. In particular, broadcast-limit deferrals are summarized by worker cycle and logged only at debug level; routine media-wait and account-cooldown messages are also debug-only. Errors, warnings, and successful operational events remain available at their configured level.

## Retention

`deleteLogFilesAfterDays` controls retention for dated execution logs and system-summary logs. The default is `5`. Expired dated log files are removed at startup and periodically while the process is running. Other files in the logs directory are not removed by this cleanup.

Example:

```json
{
  "logDirectory": "logs",
  "logLevel": "info",
  "deleteLogFilesAfterDays": 5
}
```

## System summary file

At startup, after the background workers are started, TeleAuto creates a separate file named:

`YYYY-MM-DD HH-mm TeleAutoSystemSummary.log`

If the same-minute filename already exists, a seconds suffix is added to keep each execution's summary separate. The first summary is written immediately; subsequent summaries are written every `systemSummaryIntervalMinutes` minutes.

The summary begins with:

- `StartTime`: when the TeleAuto process was launched.
- `CurrentTime`: when that summary snapshot was generated.
- `Running`: elapsed whole minutes since process launch.

`overwriteSummaryLogs: true` (default) replaces the previous snapshot in this execution's summary file, keeping it short. `false` appends each snapshot, retaining a history for the current execution.

Example:

```json
{
  "systemSummaryIntervalMinutes": 5,
  "overwriteSummaryLogs": true
}
```

## Summary terminology

- `MEDIA DOWNLOAD`: media records waiting to download, currently downloading, active download count/concurrency, and lifetime completed/failed totals.
- `MEDIA DOWNLOAD (since previous summary)`: media downloads completed or failed since the preceding snapshot.
- `CONVERSION`: conversion batches by current status.
- `CONVERSION (since previous summary)`: conversion batches completed or failed since the preceding snapshot.
- `BROADCAST`: broadcast tasks by current status.
- `BROADCAST (since previous summary)`: broadcast tasks completed or failed since the preceding snapshot.

The `since previous summary` rows are interval deltas; the main rows are current queue/status totals.

## Operational notes

- Execution logs and summary logs are separate by design.
- Summary snapshots are not copied into the execution log; the execution log records that the summary was refreshed.
- Routine broadcast-limit deferrals are expected queue behavior, not errors. Use `logLevel: "debug"` only when actively diagnosing them.
- The logger continues to mirror console output to the terminal while writing it to the execution log.
