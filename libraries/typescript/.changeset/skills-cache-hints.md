---
"mcp-use": patch
"@mcp-use/client": patch
---

Include required SEP-2640 `ttlMs` and `cacheScope` cache hints on `skills/list`, `skills/get`, and `resources/directory/read` server responses on protocol revision 2026-07-28 and later, and add `ttlMs` and `cacheScope` fields to the corresponding `@mcp-use/client` result interfaces. `listAllSkills` combines hints across pages and leaves out any hint a page does not provide.
