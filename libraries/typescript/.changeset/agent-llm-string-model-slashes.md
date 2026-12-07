---
"@mcp-use/agent": patch
---

The LangChain bridge's `"provider/model"` strings now split on the first slash, so model IDs that contain slashes (such as `groq/openai/gpt-oss-120b`) are accepted, matching the native `MCPAgent`. Inherited object property names such as `constructor` are no longer accepted as providers.
