# TeleAuto configuration and worker lifecycle guide

This guide documents the five JSON files currently loaded by `src/core/config/ConfigManager.js` and explains which modules consume their settings, when settings take effect, and where the implementation has limitations.

## Files in this guide

- [`config.json.md`](config.json.md) — application-wide configuration, logging, media, conversion and global broadcast limits.
- [`accounts.json.md`](accounts.json.md) — Telegram accounts, account flags and account-level broadcast limits.
- [`source-channels.json.md`](source-channels.json.md) — monitored source channels, history sync and source-to-destination routing.
- [`destination-channels.json.md`](destination-channels.json.md) — broadcast destinations, sender account, provider allowlist, deletion and local limits.
- [`providers.json.md`](providers.json.md) — URL host aliases and canonical URL normalization.
- [`WORKER_MANAGER_DESIGN.md`](WORKER_MANAGER_DESIGN.md) — assessment and recommended design for starting workers only when work is available.

## Configuration loading and restart rule

`ConfigManager.loadAll()` reads all five JSON files once during CLI startup. The current code does not watch the files or reload them dynamically. **Stop and restart TeleAuto after editing any JSON configuration file.** A malformed JSON file is caught by `ConfigManager`, logged, and replaced in memory with that file's default (`{}` or `[]`); this can make the application start with missing configuration rather than fail fast.

## Important scope terminology

Broadcast limits exist at three independent scopes:

1. Global: `config.json` → `broadcastLimits`.
2. Account: one account in `accounts.json` → `broadcastLimits`.
3. Destination: one channel in `destination-channels.json` → `broadcastLimits`.

All configured scopes are checked. A send is allowed only if **every applicable scope** allows it. The strictest positive value for a given metric is therefore the effective cap. A local value does not override a stricter global value, and a global value does not erase a stricter local value.

## Important implementation gaps

- `accounts.json` fields `monitoringEnabled` and `conversionEnabled` are currently not enforced by the source code.
- `conversionTimeoutSeconds` exists in `config.json` but is not read by the current source code.
- Several workers use permanent polling timers; see `WORKER_MANAGER_DESIGN.md`.
- The current implementation is designed for one TeleAuto process using a database. It does not provide distributed task claiming/quota reservation for multiple app instances.

## Environment file

The `.env` file is separate from these JSON files. The current code requires `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, and `MONGODB_URI`. Keep it private and do not put secrets in the JSON configuration files.
