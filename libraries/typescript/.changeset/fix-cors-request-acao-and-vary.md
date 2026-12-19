---
"mcp-use": patch
---

Ignore incoming `Access-Control-Allow-Origin` request headers and preserve existing `Vary` response headers when merging CORS headers in `corsFetchMiddleware`.
