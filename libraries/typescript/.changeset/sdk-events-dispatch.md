---
"mcp-use": patch
---

Use extension middleware to wrap Events methods on `2026-07-28`. ChatGPT clients that use `initialize` still receive webhook catalogs and JSON replies. Setting `legacy: "reject"` now rejects legacy Events requests too.
