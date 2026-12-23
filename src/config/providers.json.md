# `src/config/providers.json`

## Purpose

Defines canonical provider names and hostname aliases used by `URLNormalizer.normalize()`. It is loaded by `ConfigManager` and consulted when a raw URL is normalized before being stored as a link.

**Changes take effect after restarting TeleAuto.**

## Field reference

| Field | Used by | Behaviour and limitations |
|---|---|---|
| `provider` | `URLNormalizer.normalize()` | Canonical provider name returned when a URL hostname matches one of this provider's aliases. Keep this value consistent with `config.json` → `converters[].providerId`; otherwise normalized identity and conversion classification can disagree. |
| `aliases` | `URLNormalizer.normalize()` | Array of hostname strings. The code compares the parsed URL hostname against each alias using exact string equality. Use lowercase hostnames without protocol, path, query or trailing slash, e.g. `www.example.com`. |

## Example

```json
[
  {
    "provider": "terabox",
    "aliases": [
      "terabox.com",
      "www.terabox.com",
      "1024tera.com"
    ]
  }
]
```

## What this file does not do

- It does not choose which converter bot receives a link. That is configured in `config.json` → `converters`.
- It does not define the converter bot username or Telegram account.
- It does not create provider keyword rules. `MonitoringModule` identifies a provider by checking each converter's `matchKeywords` against the raw URL text.
- It does not define destination allowlists. Those are in `destination-channels.json` → `allowedProviders`.

## Keep provider IDs consistent

For a provider such as `terabox`, keep the same ID in:

1. `providers.json` → `provider`.
2. `config.json` → `converters[].providerId`.
3. `destination-channels.json` → `allowedProviders` entries, if used.

The current sample config also has a `diskwala` converter entry in `config.json`, but `providers.json` has no `diskwala` entry. That is not necessarily a fatal error: without a matching alias, URL normalization keeps the raw hostname as its canonical host. However, provider naming/normalization should be reviewed so the intended provider IDs are consistent.
