---
"mcp-use": patch
"@mcp-use/cli": patch
"@mcp-use/client": patch
"@mcp-use/inspector": patch
---

Add the SEP-2640 `size` field to every skill resource entry on `skills/list` and `skills/get`. The CLI skills loader records each file's raw byte length, and the server derives it from file contents for snapshots from older tooling. `@mcp-use/client` types the field, and the Inspector rejects a skill resource whose byte length differs from its advertised `size`, as it already does for a digest mismatch.
