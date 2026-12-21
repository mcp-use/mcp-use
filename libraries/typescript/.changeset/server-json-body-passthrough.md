---
"mcp-use": patch
---

Uploads such as `application/jsonl` and `application/json-seq` now reach custom routes instead of getting a 400, because the server only parses the `application/json` media type. A body that is not valid JSON now gets a JSON-RPC -32700 parse error as JSON, the reply MCP clients expect, instead of plain text "Invalid JSON".
