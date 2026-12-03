---
"mcp-use": patch
"@mcp-use/client": minor
"@mcp-use/inspector": patch
---

MCP Events (experimental): a refused anonymous webhook subscription now explains that webhooks need an authenticated client and links to the docs (`data.docs`). With `MCP_USE_EVENTS_INSECURE=1`, `events/list` reports `_meta["com.mcp-use/events"].insecure`; the new `getEventsCatalog()` returns it, and the Inspector shows a banner that anonymous webhook subscriptions are allowed. The Inspector now loads the events catalog on connect and on `notifications/events/list_changed`, so the Events tab opens with it.
