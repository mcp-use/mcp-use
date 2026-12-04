---
"mcp-use": patch
---

Docs: `view.domain` is the app's own origin, which ChatGPT uses for "Open in app" and link handling. ChatGPT serves Views from `https://mcp-endpoint-<hash>.web-sandbox.oaiusercontent.com`, derived from the registered MCP server URL; the MCP Apps CSP docs describe where to allow it.
