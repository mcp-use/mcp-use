---
"@mcp-use/client": patch
---

`invalidateCredentials()` now removes tokens and client registrations saved on disk under the default `mcp:auth` prefix. Previously they were left behind, so Node clients kept reusing rejected credentials.
