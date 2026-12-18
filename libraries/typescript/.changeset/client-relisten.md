---
"@mcp-use/client": patch
---

Re-open the change-notification stream (`subscriptions/listen`) when it drops. Before, a server restart, proxy timeout or network blip ended `tools/list_changed`, `prompts/list_changed` and `resources/list_changed` delivery for the rest of the connection while tool calls kept working. The connector now re-listens with backoff and refreshes each subscribed list once (past the response cache), so changes made while the stream was down are not missed.
