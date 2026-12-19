---
"mcp-use": patch
---

Fix `ctx.auth` in `mcp:*` middleware and observers changing shape after `await next()` on `tools/call`: the tool callback's projected auth no longer overwrites the SDK `AuthInfo` on the shared request context.

Deleting a middleware context field now removes it from the middleware view. In particular, deleting `ctx.auth` keeps it absent after the callback projects its own auth.
