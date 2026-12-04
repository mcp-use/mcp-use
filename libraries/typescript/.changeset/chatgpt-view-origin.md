---
"mcp-use": minor
---

Add `chatgptViewOrigin(mcpEndpoint)`, which returns the origin ChatGPT serves an app's Views from (`https://mcp-endpoint-<hash>.web-sandbox.oaiusercontent.com`, derived from the registered MCP server URL). Use it in `cors`, `allowedOrigins`, and `frame-ancestors` where a View's origin is checked. `view.domain` remains the app's own origin, used by ChatGPT for "Open in app" and link handling.
