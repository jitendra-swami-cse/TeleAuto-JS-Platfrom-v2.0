# TeleAuto Platform

TeleAuto monitors configured Telegram source channels, extracts supported links, sends them to configured converter bots, optionally downloads source media, and broadcasts completed links to configured destination channels.

## Start here

- [User guide](docs/USER_GUIDE.md) — installation, first run, daily operation and safe testing.
- [Configuration reference](docs/CONFIGURATION.md) — every supported JSON and environment setting.
- [Broadcast limits](docs/BROADCAST_LIMITS.md) — global, account and destination-channel quotas.
- [Developer guide](docs/DEVELOPER_GUIDE.md) — architecture, data flow, models and safe feature development.
- [Debugging guide](docs/DEBUGGING.md) — logs, diagnostics, tests and common failure paths.

## Quick start

1. Install a supported Node.js release and MongoDB.
2. Run `npm install`.
3. Copy `.env.example` to `.env`; set `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` and `MONGODB_URI`.
4. Configure `src/config/accounts.json`, `source-channels.json`, `destination-channels.json`, `providers.json` and `config.json`.
5. Ensure the account session files exist under `storage/sessions/` and belong to the configured accounts.
6. Run `npm start`.

Never share `.env`, Telegram session files, production logs, or database backups. They may contain credentials or private account activity.

## Tests

Run the deterministic worker test suite:

```bash
npm run test:phase3-4
```

The suite uses fakes; it does not send real Telegram messages or prove live Telegram/MongoDB behavior. See the developer and debugging guides.

## Important operational constraint

Run one application instance against a given MongoDB database. The workers use in-process execution locks and are not designed for multiple independent TeleAuto processes to claim the same queued work safely.


## Log files

Every application execution writes to its own dated log file under `logs/`. Old dated logs are removed according to `deleteLogFilesAfterDays` (default 5). The system summary is written separately to a `YYYY-MM-DD HH-mm TeleAutoSystemSummary.log` file and refreshed at `systemSummaryIntervalMinutes`. Set `overwriteSummaryLogs` to `false` to retain every summary snapshot in that file.
