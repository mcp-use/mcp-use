---
"mcp-use": patch
---

The server now parses only `application/json` and `+json` bodies before routes run, so uploads such as `application/jsonl` and `application/json-seq` reach custom routes instead of getting a 400. A body that is not valid JSON now gets a JSON-RPC -32700 parse error as JSON, the reply MCP clients expect, instead of plain text "Invalid JSON". `+json` types that were not parsed before, such as `application/vnd.api+json`, now get that 400 too when the body is malformed.
