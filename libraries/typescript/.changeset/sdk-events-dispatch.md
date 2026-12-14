---
"mcp-use": patch
---

Register MCP Events through the official SDK extension API so modern calls use SDK protocol validation, middleware and result metadata. Keep legacy JSON responses, routing header errors and list-change streams compatible. Servers configured with `legacy: "reject"` now reject legacy Events calls too.
