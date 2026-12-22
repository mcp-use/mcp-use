---
"mcp-use": minor
---

Add experimental MCP Tasks to servers, so a tool can answer at once and finish its work later. Set `tasks: {}`, then call `ctx.tasks.create()` in a tool. Use `server.tasks.handle(taskId)` to finish a task from a queue or another instance.

Add a `storage` option to `MCPServer`. `tasks` and `oauthProxy` use it when they have no `storage` of their own.
