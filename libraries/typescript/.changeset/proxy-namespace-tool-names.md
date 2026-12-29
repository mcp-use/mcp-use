---
"mcp-use": patch
---

Keep `server.proxy()` names valid when an upstream's server name or config key contains spaces or punctuation. Each run of characters other than letters, digits, `_` and `-` in the namespace now becomes a single `_`, so an upstream named `Acme Weather` exposes `Acme_Weather_forecast` instead of `Acme Weather_forecast`, which MCP clients flag as an invalid tool name and OpenAI and Anthropic reject as a function name. Namespaces made only of letters, digits, `_` and `-` are unchanged. Namespaces containing dots (for example `weather.internal`) are renamed too (`weather_internal_forecast`), because LLM function names do not allow dots.
