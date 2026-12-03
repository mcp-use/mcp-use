---
"mcp-use": patch
"@mcp-use/cli": patch
---

MCP Events (experimental): when `onSubscribe` refuses a webhook renewal with an `EventsError`, the existing subscription is deleted, so deliveries stop at once instead of at expiry. New and renewed subscriptions always expire: `ttlMs: null` gets the default lifetime (`events.defaultTtlMs`, 24 hours) instead of never expiring. Subscriptions already stored with no expiry keep it until they are renewed or unsubscribed. `mcp-use dev` now sets `MCP_USE_EVENTS_INSECURE=1` unless `.env` sets it, including with `--tunnel` or a non-loopback `--host`, so a tunnel started from the Inspector behaves the same as `--tunnel`; it prints a warning when a tunnel starts or `--host` is not loopback. Set `MCP_USE_EVENTS_INSECURE=0` in `.env` to keep the production checks.
