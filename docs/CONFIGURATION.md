# Configuration Reference

All JSON files are under `src/config/`. JSON must use double-quoted keys/strings and must not contain comments or trailing commas. Channel IDs should be strings, not numbers. Restart the application after editing configuration; configuration is loaded at startup.

## Environment (`.env`)

| Variable | Required | Purpose |
|---|---|---|
| `TELEGRAM_API_ID` | Yes | Telegram application API ID |
| `TELEGRAM_API_HASH` | Yes | Telegram application API hash |
| `MONGODB_URI` | Yes | MongoDB connection URI |

Keep `.env` private and do not commit it.

## `config.json` — application-wide settings

| Key | Meaning |
|---|---|
| `batchSize` | Number of same-provider links collected for a conversion batch |
| `pollInterval` | Poll interval in seconds for conversion/broadcast workers |
| `conversionTimeoutSeconds` | Conversion response timeout |
| `messageCacheLimit` | Message-cache retention/limit setting used by the application |
| `logRetentionDays` | Daily log retention period |
| `historySyncEnabled` | Global history-sync switch |
| `historySyncDefaultLimit` | Default history message limit |
| `mediaDownloadEnabled` | Global media-download switch |
| `autoDeletionCheckIntervalMinutes` | Deletion worker polling interval |
| `converters` | Converter definitions: `providerId`, `matchKeywords`, `botUsername`, `accountId` |
| `mediaDownloadConcurrency` | Maximum simultaneous media downloads across all accounts |
| `mediaDownloadPollIntervalSeconds` | Media downloader poll interval |
| `mediaMaxAttempts` | Maximum attempts for a media download |
| `mediaProcessingTimeoutSeconds` | Stale media-processing recovery timeout |
| `mediaRetryDelaySeconds` | Base retry delay for non-FloodWait media errors |
| `broadcastMediaWaitTimeoutSeconds` | Time a broadcast waits after media download starts before text-only fallback |
| `mediaShutdownWaitTimeoutSeconds` | Graceful media-worker shutdown wait |
| `logDirectory` | Log directory, relative to project root or absolute |
| `logLevel` | Winston level: `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly` |
| `systemSummaryIntervalMinutes` | Periodic diagnostic summary interval |
| `broadcastLimits` | Global broadcast quota object; see [Broadcast limits](BROADCAST_LIMITS.md) |

`broadcastLimits` accepts `maxPerHour`, `maxPerDay`, and `minGapMinutes`. Example: `"broadcastLimits": { "maxPerHour": 20, "maxPerDay": 100, "minGapMinutes": 2 }`. An empty object disables global quotas.

## `accounts.json`

Each array item represents one Telegram account:

| Key | Meaning |
|---|---|
| `_id` | Stable account identifier referenced by other config files |
| `phoneNumber` | Account phone number used for login |
| `enabled` | Whether the account is connected |
| `monitoringEnabled` | Whether the account is enabled for monitoring |
| `conversionEnabled` | Whether the account is enabled for conversion |
| `broadcastingEnabled` | Whether the account is eligible for broadcast tasks |
| `sessionFile` | Session filename under `storage/sessions/` |
| `broadcastLimits` | Optional account-specific `maxPerHour`, `maxPerDay`, `minGapMinutes` |

Example account limit: `"broadcastLimits": { "maxPerHour": 8, "maxPerDay": 50 }`. Add this object to the relevant account item; do not replace its other fields.

## `source-channels.json`

Each item configures a monitored Telegram source:

| Key | Meaning |
|---|---|
| `telegramChannelId` | Source channel ID as a string |
| `telegramChannelUsername` | Display/username label |
| `title` | Friendly title |
| `ownerAccountId` | Account that owns/listens to the source |
| `historySyncEnabled` | Whether history sync is enabled for this source |
| `historySyncLimit` | Maximum history messages to inspect |
| `mediaDownloadEnabled` | Per-source media-download override |
| `channelCategoryOrNiche` | Optional descriptive grouping |
| `broadcastTo` | Optional destination ID allowlist; absent/empty means all destinations |

## `destination-channels.json`

Each item configures a broadcast destination:

| Key | Meaning |
|---|---|
| `telegramChannelId` | Destination channel ID as a string |
| `telegramChannelUsername` | Optional display/username label |
| `title` | Friendly title |
| `ownerAccountId` | Account used to send to this destination |
| `channelCategoryOrNiche` | Optional descriptive grouping |
| `autoDeletionAfterHours` | Delete a sent message after this many hours; `0` disables scheduled deletion |
| `allowedProviders` | Optional provider ID allowlist; absent/empty allows all providers |
| `broadcastLimits` | Optional destination-specific `maxPerHour`, `maxPerDay`, `minGapMinutes` |

## `providers.json`

Provider definitions are loaded from this file. Keep each provider's ID consistent with `providerId` used in converter configuration and link records. Provider-specific fields should follow the existing file structure; do not invent fields that the application does not read.

## Related operational files

- `storage/sessions/`: private Telegram session files. Never replace these with sample files.
- `data/media/`: downloaded media.
- `logs/`: runtime logs.
- MongoDB: authoritative persistent task and link state.

## Validation

After editing JSON, validate syntax before starting:

```bash
node -e "for (const f of ['src/config/config.json','src/config/accounts.json','src/config/source-channels.json','src/config/destination-channels.json','src/config/providers.json']) JSON.parse(require('fs').readFileSync(f,'utf8')); console.log('JSON OK')"
```


## Logging and system summary

| Setting | Default | Meaning |
|---|---:|---|
| `logDirectory` | `logs` | Directory for execution logs and system summary files |
| `logLevel` | `info` | `debug`, `info`, `warn`, or `error`; routine broadcast-limit deferral aggregates are debug-only |
| `deleteLogFilesAfterDays` | `5` | Delete dated execution and summary log files older than this many days |
| `systemSummaryIntervalMinutes` | `5` | How often the system summary file is refreshed |
| `overwriteSummaryLogs` | `true` | `true` replaces the previous summary in the current run's file; `false` appends each summary snapshot |

Each application start creates a separate execution log named `YYYY-MM-DD HH-mm.log` (a seconds suffix is added only if another run already used that minute). The timestamp inside each log is `YYYY-MM-DD HH-mm-ss [LEVEL]`. A separate `YYYY-MM-DD HH-mm TeleAutoSystemSummary.log` file is created for the system summary.
