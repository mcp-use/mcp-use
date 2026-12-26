---
"mcp-use": patch
---

Guard `MCP_USE_OAUTH_DEBUG` with `oauthEnvironmentValue()`, require explicit `"1"` or `"true"` to enable debug logging, and stop logging raw non-JWT bearer token previews.
