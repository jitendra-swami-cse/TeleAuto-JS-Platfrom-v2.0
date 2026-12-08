# User Guide

## What the application does

1. Connects enabled Telegram accounts.
2. Listens to enabled source channels.
3. Extracts URLs matching a configured converter provider.
4. Creates conversion batches and sends them to the provider bot using the configured account.
5. Receives converted URLs and records completed links.
6. Creates broadcast tasks for eligible destination channels.
7. Optionally downloads source media and broadcasts media with the converted URL as caption. If media is unavailable or its configured wait expires after download starts, the worker sends text only.
8. Optionally schedules destination-message deletion.

## First-time setup

1. Install Node.js and MongoDB.
2. In the project directory run `npm install`.
3. Copy `.env.example` to `.env` and fill in the Telegram API ID/hash and MongoDB connection string.
4. Configure accounts and their permissions in `src/config/accounts.json`.
5. Add source channels in `src/config/source-channels.json`.
6. Add destination channels in `src/config/destination-channels.json`.
7. Configure converter providers and their bot/account mapping in `src/config/config.json` and `src/config/providers.json` as applicable.
8. Keep each account's authorized `.session` file in `storage/sessions/`; the configured `sessionFile` must match its filename.
9. Start with a separate test database and test channels before enabling production broadcasting.

Telegram API credentials are obtained from https://my.telegram.org/auth?to=apps. The application does not include or provide credentials.

## Start and stop

- Start: `npm start`
- Stop: press `Ctrl+C`; the application attempts a graceful shutdown, stops workers, disconnects Telegram clients and closes MongoDB/logging.

Do not start the normal application and a debugger worker against the same database at the same time.

## Account roles

An account must be `enabled: true` to connect. The role flags control which activities may use it:

- `monitoringEnabled`: listen to configured source channels.
- `conversionEnabled`: account may be used for converter interactions where configured.
- `broadcastingEnabled`: account is eligible as a broadcasting account.

A converter's `accountId` selects the account used to message that converter bot. A destination channel's `ownerAccountId` selects the account used to broadcast to that destination.

## Source and destination routing

A source channel's `broadcastTo` array, when non-empty, restricts its links to those destination channel IDs. If absent or empty, all configured destinations remain eligible. A destination's `allowedProviders`, when non-empty, restricts it to links from those provider IDs. Both filters apply.

## Broadcasting limits

Limits can be set globally in `config.json`, per account in `accounts.json`, and per destination in `destination-channels.json`. See [Broadcast limits](BROADCAST_LIMITS.md) for the exact keys and behavior. No quota is imposed when a limit is omitted.

## Media behavior

- Global media downloads can be disabled with `mediaDownloadEnabled: false`.
- A source can disable its own media downloads with `mediaDownloadEnabled: false`.
- `mediaDownloadConcurrency` is global across all connected accounts.
- Broadcast tasks wait while media is pending. The media wait timeout starts only when the downloader has actually started the download.
- If media fails or the wait timeout expires, the destination receives a text-only message.

## Monitoring health

Review `logs/` for daily rotating logs. The periodic system summary reports account/worker state, queue counts, recent activity, FloodWait events and process memory. A summary is operational telemetry, not proof that Telegram permissions or external converter workflows are healthy.

## Safe operating practices

- Back up MongoDB and the project configuration before changing settings.
- Use test accounts/channels and a separate MongoDB database for acceptance testing.
- Start with conservative broadcast quotas and media concurrency.
- Do not run multiple application instances against one database.
- Keep `.env`, `storage/sessions/`, `logs/`, and `data/media/` private.
