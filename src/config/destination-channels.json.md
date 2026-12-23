# `src/config/destination-channels.json`

## Purpose

Each array entry defines a Telegram destination where converted links are broadcast. `BroadcastTaskCreator` builds tasks using source routing and provider filters; `BroadcastWorker` sends the message; `DeletionWorker` processes scheduled deletion records.

**Changes take effect after restarting TeleAuto.** The current code does not reload this file dynamically.

## Field reference

| Field | Used by | Behaviour and limitations |
|---|---|---|
| `telegramChannelId` | `BroadcastTaskCreator`, `BroadcastWorker`, `BroadcastRulesChecker`, `DeletionWorker` | Destination Telegram channel ID. Keep it a string and ensure the sending account has permission to post and delete messages. |
| `telegramChannelUsername` | **No current consumer found** | Human-readable label kept for your own reference. The current source code does not read this field; it is not the routing key. |
| `title` | `BroadcastTaskCreator`, `BroadcastWorker` | Friendly destination name used in logs and broadcast bookkeeping. |
| `ownerAccountId` | `BroadcastTaskCreator` | Account ID assigned to each task for this destination. It must match an enabled, connected account. The current code prefers this value even if it is invalid or the account is not broadcasting-enabled; it does not robustly validate/fallback in that case. |
| `channelCategoryOrNiche` | **No current consumer found for destination entries** | Present in the sample config but not used by the current source code. It does not currently route or filter broadcasts. |
| `autoDeletionAfterHours` | `BroadcastWorker` | After a successful send, creates a deletion task due after this many hours. Use a positive number. `0` disables scheduled deletion because the current code checks truthiness. Negative values are not validated and should not be used. |
| `allowedProviders` | `BroadcastTaskCreator` | Optional provider ID allowlist. If present and non-empty, a destination accepts only links whose `providerId` is included. If absent or empty, all provider IDs are allowed. IDs must match `config.json` converter `providerId` values. |
| `broadcastLimits` | `BroadcastRulesChecker` | Destination-level rolling limits. They apply to all accounts sending into this destination. They are additional to global and account-level limits. |

## Destination-level broadcast limits

Example:

```json
{
  "telegramChannelId": "-1001234567890",
  "title": "Example destination",
  "ownerAccountId": "ExampleAccount",
  "autoDeletionAfterHours": 24,
  "allowedProviders": ["terabox"],
  "broadcastLimits": {
    "maxPerHour": 5,
    "maxPerDay": 30,
    "minGapMinutes": 10
  }
}
```

These quotas apply to the destination regardless of which account sends to it. For a task, the global, account and destination scopes must all allow the send. Example: global 20/hour, account 12/hour, destination 5/hour → effective ceiling 5/hour. If global is 3/hour, the effective ceiling is 3/hour.

The counters use successfully completed `BroadcastTask` records in rolling 60-minute and 24-hour windows. `minGapMinutes` is the minimum time between successful sends to this destination. Missing, null, zero or negative values do not impose that individual limit.

## Routing order

A link reaches a destination only if:

1. The source's `broadcastTo` is empty/absent or contains this destination ID.
2. The destination's `allowedProviders` is empty/absent or contains the link's `providerId`.
3. A broadcast task can be created and the assigned sender account can actually connect/send.

## Important implementation limitations

- If `ownerAccountId` is set to an account that is disabled, disconnected or invalid, the task may fail even if another account has `broadcastingEnabled: true`.
- `broadcastingEnabled` is not checked against the specific `ownerAccountId` selected for a destination. Validate this manually until task creation is fixed.
- `autoDeletionAfterHours` schedules deletion only after a successful send that returns a Telegram message ID. Actual deletion may be late because `DeletionWorker` polls at `autoDeletionCheckIntervalMinutes` intervals.
- The current deletion worker uses the account ID saved on the broadcast task. That account needs permission to delete the destination message.
