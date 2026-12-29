---
"@mcp-use/client": patch
---

Send a single Authorization header when `authToken` is set and `headers` already has an Authorization header spelled differently, such as `authorization`. The HTTP connector used to keep both keys, so the server received both bearer tokens in one value and could reject the connection with HTTP 401.
