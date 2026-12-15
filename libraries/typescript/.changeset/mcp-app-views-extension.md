---
"mcp-use": minor
---

Servers with MCP App views now advertise `io.modelcontextprotocol/ui` with empty settings. Application extensions can require Views and wrap reads of both current and cached view URIs. Existing `view` declarations keep working without configuration changes.

On mixed-auth servers, resources and templates that handle cached view URIs retain their normal sign-in and scope requirements.
