---
"@mcp-use/client": minor
"@mcp-use/inspector": patch
---

Install client extensions through `clientOptions.extensions` and import `ClientExtension` and `ClientExtensionContext` from `@mcp-use/client`. Events and UI extensions can supply their own capability settings. Use `connection.skills` to load a full catalog and verify file contents. The existing Skills helpers still support older servers and custom connectors.

React clients refresh Skills on resource changes when the server advertises support. The Inspector enables `probeSkillsOnResourceChange` under `mcp-use dev` so hot reload can discover the first skill without reconnecting.
