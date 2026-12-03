---
"@mcp-use/inspector": patch
---

fix(inspector): keep Events webhook subscriptions unsubscribable when their inbox is gone or unreachable

- When the stored webhook inbox is gone (404) or can't be reached while restoring, its saved subscriptions are now still listed with an error and stay stored, instead of being dropped while they remain live on the MCP server. A temporary failure is retried, and no new inbox replaces one that may still exist.
- Unsubscribing a subscription the server no longer has (`-32023` in the official dialect, for example after it expired) now removes the row.
- A lost subscription keeps its error after a reload, also once it is stored under a new inbox.
