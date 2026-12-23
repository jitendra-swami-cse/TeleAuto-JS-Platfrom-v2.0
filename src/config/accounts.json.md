# `src/config/accounts.json`

## Purpose

Each array entry defines one Telegram user account. `ConfigManager.getEnabledAccounts()` returns only entries with `enabled: true`; the CLI connects those accounts and attaches a new-message listener to each connected client.

**Changes take effect after restarting TeleAuto.** Account sessions are stored under `storage/sessions/`; do not overwrite or share session files between different accounts.

## Field reference

| Field | Used by | Behaviour and limitations |
|---|---|---|
| `_id` | `ConfigManager`, `ClientManager`, converter config, source/destination configs, task records | Stable internal account key. It must exactly match `accountId` in `config.json` converter entries and `ownerAccountId` in channel configs. Changing it without updating all references can break account lookup for history sync, media downloads, conversion and broadcasts. |
| `phoneNumber` | `ClientManager.login()` | Phone number used if the saved session is not authorized and interactive login is required. Include country code. It is not a replacement for the saved session. |
| `enabled` | `ConfigManager.getEnabledAccounts()`, CLI startup | `true` means TeleAuto attempts to connect this account. `false` excludes it from startup connections and enabled-account lookup. It is the actual master account connection switch. |
| `monitoringEnabled` | **No current consumer found** | Present in the sample config but not enforced. Setting it to `false` does not currently stop this account's Telegram listener from monitoring source channels. All connected clients receive listeners; source filtering is by channel ID, not this flag. |
| `conversionEnabled` | **No current consumer found** | Present in the sample config but not enforced. Conversion uses the account specified by `config.json` → `converters[].accountId`, provided that account is enabled and connected. |
| `broadcastingEnabled` | `BroadcastTaskCreator` | Used to build the list of enabled accounts eligible for broadcasting and to detect whether any such account exists. **Important bug/limitation:** when creating each destination task, the code prefers `destination.ownerAccountId` without verifying that this particular account is enabled or has `broadcastingEnabled: true`. Therefore, set destination `ownerAccountId` to an enabled, connected account that is intended to broadcast. The flag is not a complete per-account enforcement boundary today. |
| `sessionFile` | `SessionManager` | Filename under `storage/sessions/`. Keep it unique per account. Losing it may require logging in again; exposing it can expose the Telegram account session. |
| `broadcastLimits` | `BroadcastRulesChecker` | Account-level rolling quotas. They apply to completed broadcasts sent by this account across all destination channels. These are additional to global and destination limits; see below. |

## Account-level broadcast limits

Example:

```json
{
  "_id": "ExampleAccount",
  "enabled": true,
  "broadcastingEnabled": true,
  "broadcastLimits": {
    "maxPerHour": 12,
    "maxPerDay": 60,
    "minGapMinutes": 3
  }
}
```

Interpretation:

- `maxPerHour: 12`: at most 12 successfully completed sends by this account in the preceding rolling 60 minutes.
- `maxPerDay: 60`: at most 60 successfully completed sends by this account in the preceding rolling 24 hours.
- `minGapMinutes: 3`: at least 3 minutes between successful sends by this account, regardless of destination.

### Which limit wins?

All scopes are enforced together. Example:

| Scope | Hourly limit |
|---|---:|
| Global `config.json` | 30 |
| This account | 12 |
| Destination channel | 20 |
| **Effective for a task using this account and destination** | **12/hour** |

If global is 8, the effective cap is 8. If destination is 5, it is 5. A higher account value never overrides a lower global or destination value. Missing/zero/negative values mean no limit at that scope for that metric.

The account scope is derived from `BroadcastTask.broadcasterAccountId`. If a destination is assigned to a different account, that other account's limits apply. Quotas count only successful `COMPLETED` tasks; they use rolling 60-minute and 24-hour windows.

## Operational cautions

1. Do not set `enabled: false` for an account still referenced as a converter account or a channel owner unless you have reassigned those roles.
2. For every destination, verify `ownerAccountId` points to a connected account. The current task creator does not reliably fall back when the destination contains an invalid but non-empty owner ID.
3. Do not rely on `monitoringEnabled` or `conversionEnabled` until code is changed to enforce them.
4. The current implementation connects enabled accounts at startup; it does not dynamically connect/disconnect accounts when this file is edited.
