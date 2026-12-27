---
"@mcp-use/client": patch
---

Send `Mcp-Param-*` headers on `events/*` requests for arguments annotated with `x-mcp-header`, and leave event types with invalid annotations out of `events/list`.
