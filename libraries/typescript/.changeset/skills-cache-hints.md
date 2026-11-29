---
"mcp-use": patch
"@mcp-use/client": patch
---

Include required SEP-2640 `ttlMs` and `cacheScope` cache hints on `skills/list`, `skills/get`, and `resources/directory/read` server responses, and add `ttlMs` and `cacheScope` fields to the corresponding `@mcp-use/client` result interfaces.
