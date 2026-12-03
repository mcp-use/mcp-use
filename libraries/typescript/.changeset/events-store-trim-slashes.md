---
"mcp-use": patch
---

Trim trailing slashes from the `fileEventsStore` directory and the `upstashEventsStore` URL without a regex, so a value with many slashes can't make it slow.
