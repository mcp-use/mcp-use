---
"mcp-use": patch
---

Fix `redisStorage` with ioredis clients. Every storage call failed with "command.setReplyContext is not a function".
