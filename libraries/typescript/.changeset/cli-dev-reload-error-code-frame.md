---
"@mcp-use/cli": patch
---

When a save breaks the server entry during `mcp-use dev`, the `reload failed` message now keeps the error's line breaks, so a syntax error's code frame shows the broken line and points at the column, as it already does when `dev` starts. Previously every whitespace run was collapsed into one space, which flattened the frame into a single unreadable line.
