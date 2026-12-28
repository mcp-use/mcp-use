---
"mcp-use": minor
---

Add experimental MCP Tasks to servers, so a tool can answer at once and finish its work later. Set `tasks: {}`, then call `ctx.tasks.create()` in a tool. Use `server.tasks.handle(taskId)` to finish a task from a queue or another instance.

Tasks live in memory by default. Set `tasks.store` to share task state across server instances.
