---
"@mcp-use/client": minor
"@mcp-use/inspector": minor
"@mcp-use/cli": patch
---

Support experimental MCP Tasks. `callTool` now waits for a tool that answers with a task and returns its final result. Pass `onTask` to follow progress. The Inspector shows the status of a running task, and `mcp-use client <server> tools call <tool> --timeout <ms>` limits the whole task.
