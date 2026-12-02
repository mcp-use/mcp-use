---
"mcp-use": minor
"@mcp-use/client": minor
---

MCP Events are experimental and may change in a minor release. Event filters now see the subscriber: `match(ctx, event, args)` (replacing `matches(args, data)`) and a new `onSubscribe(ctx, args)` hook receive `ctx.principal` and `ctx.userId`, for webhook delivery and `events/poll`. Throw `new EventsError("forbidden", message)` from `onSubscribe` to refuse a subscribe or poll with `-32024`.
