---
"mcp-use": patch
"@mcp-use/client": patch
"@mcp-use/agent": patch
"@mcp-use/cli": patch
"@mcp-use/inspector": patch
---

Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
