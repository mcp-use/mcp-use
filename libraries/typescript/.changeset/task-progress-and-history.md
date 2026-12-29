---
"mcp-use": patch
"@mcp-use/client": patch
"@mcp-use/inspector": patch
---

Keep progress updates in order across handles on the same server instance. Report working task IDs before the first poll and enforce the total deadline even when the server returns a late result. The Inspector retains up to 100 finished runs per server and 200 activity entries per run, keeping active runs available.
