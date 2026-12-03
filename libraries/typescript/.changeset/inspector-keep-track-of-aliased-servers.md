---
"@mcp-use/client": patch
"@mcp-use/inspector": patch
---

Keep servers in place in the Inspector's server list. `McpClientProvider` no longer drops a server from `servers` while `updateServer` or `reconnectServer` remounts it, so the Inspector stays on the server after you save connection settings instead of falling back to the dashboard, and reconnecting no longer moves the server to the end of the list. Auto-connected servers no longer get "Auto-connected Server" as their alias (existing saved placeholders are cleared), OAuth redirects and tunnel recovery keep the user's alias, and server avatars keep their colors when the list changes.
