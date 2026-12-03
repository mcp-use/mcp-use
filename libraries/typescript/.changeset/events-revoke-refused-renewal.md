---
"mcp-use": patch
"@mcp-use/cli": patch
---

MCP Events (experimental): when `onSubscribe` refuses a webhook renewal with an `EventsError`, the existing subscription is deleted, so deliveries stop at once instead of at expiry. Every subscription now expires: `ttlMs: null` gets the default lifetime (`events.defaultTtlMs`, 24 hours) instead of never expiring. `mcp-use dev` now always runs with insecure events (`MCP_USE_EVENTS_INSECURE=1`), including with `--tunnel` or a non-loopback `--host`, so a tunnel started from the Inspector behaves the same as `--tunnel`; `--tunnel` prints a warning. Set `MCP_USE_EVENTS_INSECURE=0` in `.env` to keep the production checks.
