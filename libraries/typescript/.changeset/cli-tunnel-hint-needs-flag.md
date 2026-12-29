---
"@mcp-use/cli": patch
---

`mcp-use dev`, `build` and `typecheck` no longer report a "tunnel connection timeout" for unrelated errors whose message happens to contain the word "tunnel", such as a project path like `~/code/tunnel-demo`. The tunnel hint now appears only when `--tunnel` was passed to `dev` or `build`.
