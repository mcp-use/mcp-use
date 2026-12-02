---
"@mcp-use/client": patch
"@mcp-use/inspector": patch
---

Ship the Inspector server-list fix from #3208. `client@2.5.0-canary.0` and `inspector@20.4.0-canary.0` were published before that fix merged: the Inspector keeps you on a server after you save its connection settings, reconnecting no longer moves it to the end of the list, auto-connected servers no longer get "Auto-connected Server" as their alias, and aliases survive OAuth redirects and tunnel recovery.
