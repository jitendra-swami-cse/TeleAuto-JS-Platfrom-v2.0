# Broadcasting Limits

## Three independent scopes

The broadcaster checks the following scopes before sending each queued task:

1. **Global** — all completed broadcasts from all accounts to all destinations.
2. **Account** — completed broadcasts sent using the task's `broadcasterAccountId`.
3. **Destination channel** — completed broadcasts sent to the task's `destinationChannelId`.

Every configured scope is checked. A task is sent only when all applicable scopes allow it. A limit at one scope does not override another scope.

## Supported settings

Each scope accepts these optional positive numeric values:

| Setting | Meaning |
|---|---|
| `maxPerHour` | Maximum successful broadcasts in the preceding rolling 60 minutes |
| `maxPerDay` | Maximum successful broadcasts in the preceding rolling 24 hours |
| `minGapMinutes` | Minimum time between successful broadcasts in that scope |

These are rolling durations, not calendar-hour or midnight-to-midnight counters. They do not depend on server timezone. Use positive integers for predictable configuration. Missing, `null`, zero, or negative values do not impose that particular limit.

## Where to configure

### Global — `src/config/config.json`

```json
"broadcastLimits": {
  "maxPerHour": 20,
  "maxPerDay": 100,
  "minGapMinutes": 2
}
```

### Account-wise — each object in `src/config/accounts.json`

```json
{
  "_id": "ACCOUNT_ID",
  "enabled": true,
  "broadcastingEnabled": true,
  "broadcastLimits": {
    "maxPerHour": 8,
    "maxPerDay": 50,
    "minGapMinutes": 5
  }
}
```

Keep all existing account properties; add only the `broadcastLimits` object to the account you want to restrict.

### Destination-channel-wise — each object in `src/config/destination-channels.json`

```json
{
  "telegramChannelId": "-1001234567890",
  "title": "Example destination",
  "ownerAccountId": "ACCOUNT_ID",
  "broadcastLimits": {
    "maxPerHour": 3,
    "maxPerDay": 20,
    "minGapMinutes": 15
  }
}
```

Keep all existing destination properties; add the limits object to the relevant destination.

## What happens when a limit is reached

- The task is returned to `QUEUED`; it is not marked failed.
- `scheduledAt` is set to the time the quota is expected to become available.
- The worker retries it automatically when it becomes due.
- The worker records the scope and reason in `errorMessage` and logs.
- Existing FloodWait cooldown behavior remains separate and continues to defer tasks when Telegram requests a wait.

Hourly/daily quota counts are based on `COMPLETED` broadcast tasks. Failed tasks and tasks that have not been sent do not consume quota. A task is counted once its Telegram send succeeds and the task is saved as completed.

## Choosing conservative limits

Begin with low values on a test destination, verify actual throughput and Telegram responses, then tune the global, account and channel scopes independently. These limits are application-side pacing controls; they do not guarantee compliance with Telegram's policies or prevent Telegram FloodWait responses.

## Important deployment constraint

The current workers are designed for one TeleAuto process per MongoDB database. Do not run multiple instances against the same database: cross-process atomic quota reservation and task claiming are not implemented. The quota checker does not provide a distributed lock.
