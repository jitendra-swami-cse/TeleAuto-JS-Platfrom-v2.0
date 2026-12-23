# `src/config/source-channels.json`

## Purpose

Each array entry defines a Telegram source channel that TeleAuto recognizes. `SourceChannelFilter` matches incoming Telegram messages against `telegramChannelId`. `MonitoringModule` extracts links, classifies them using `config.json` converter keywords, creates database records and may request media downloads.

**Changes take effect after restarting TeleAuto.** The current code does not reload this file while running.

## Field reference

| Field | Used by | Behaviour and limitations |
|---|---|---|
| `telegramChannelId` | `SourceChannelFilter`, `HistorySyncModule`, `MonitoringModule`, `MediaDownloader` | Telegram channel ID. Store it as a JSON string, including the `-100` prefix when that is the configured form. This is the primary matching key. |
| `telegramChannelUsername` | `MonitoringModule`, `HistorySyncModule` | Human-readable name used in log messages. It is not the primary routing key. |
| `title` | `MonitoringModule`, `HistorySyncModule`, `BroadcastTaskCreator` | Friendly display name for logs and routing diagnostics. |
| `ownerAccountId` | `HistorySyncModule`, `MediaDownloader` | Account whose connected Telegram client is preferred for history retrieval and downloading source media. It must match an enabled account `_id`. It does **not** currently restrict which connected account's new-message listener may process the channel. |
| `historySyncEnabled` | `HistorySyncModule.syncChannel()` | Per-source history-sync switch. `false` skips history retrieval for this channel even if global history sync is enabled. History sync is performed during application startup only. |
| `historySyncLimit` | `HistorySyncModule.syncChannel()` | Per-source maximum history messages to inspect. A truthy channel value takes precedence over `config.json` → `historySyncDefaultLimit`. Because code uses `||`, zero falls back to the global default; use `historySyncEnabled: false` to disable. |
| `mediaDownloadEnabled` | `MonitoringModule.processMessage()` | Per-source media-download switch. `false` prevents new media attachments from entering the download queue for this source. The global `config.json` switch has priority and can disable media downloads for every source. This does not cancel existing pending downloads. |
| `channelCategoryOrNiche` | `BroadcastTaskCreator` | Used in a routing log message when `broadcastTo` routing is active. It does not currently implement automatic category matching or destination selection by itself. |
| `broadcastTo` | `BroadcastTaskCreator` | Optional allowlist of destination `telegramChannelId` values. If this array exists and is non-empty, only listed destinations are considered. If absent or empty, all configured destinations are considered. IDs must be strings and match destination IDs exactly. |

## Routing example

```json
{
  "telegramChannelId": "-1001234567890",
  "title": "Example source",
  "ownerAccountId": "ExampleAccount",
  "historySyncEnabled": true,
  "historySyncLimit": 50,
  "mediaDownloadEnabled": true,
  "broadcastTo": ["-1005756102638"]
}
```

With a non-empty `broadcastTo`, links from this source are routed only to the destination IDs in that list, subject to each destination's `allowedProviders` filter. If no destination remains after filtering, the current task creator creates a `CONFIG_ERROR` failed task and marks the link's broadcast status failed.

## Important account/listener limitation

The CLI attaches a `NewMessage` listener to **every enabled account**. `SourceChannelFilter` checks whether a message came from a configured source channel; it does not check `ownerAccountId` or `monitoringEnabled`. `ownerAccountId` is used for history sync and as the preferred account for media downloads. If multiple connected accounts receive the same channel update, duplicate handling depends on database uniqueness and should be tested. Do not assume this field is an exclusive monitoring assignment.

## Precedence examples

- Global `historySyncEnabled: false` disables all history sync, even if a source has `historySyncEnabled: true`.
- Global `historySyncEnabled: true` plus source `historySyncEnabled: false` skips only that source.
- Global `mediaDownloadEnabled: false` disables downloads for all sources, even if source values are true.
- Global media enabled plus source `mediaDownloadEnabled: false` disables downloads only for that source.
- `broadcastTo: []` means no routing restriction in the current code; it does **not** mean broadcast nowhere.
