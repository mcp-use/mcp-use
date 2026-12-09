---
"@mcp-use/agent": patch
---

The native Anthropic and Google providers now honor `baseUrl`, `extraHeaders` and `credentials` from `ProviderConfig` (or `llmConfig`), as the OpenAI, OpenAI-compatible and Ollama providers already do. Previously they always called `api.anthropic.com` and `generativelanguage.googleapis.com` and dropped the extra headers and fetch credentials, so an AI gateway or proxy configured this way was bypassed. As with the providers' own SDKs, the Anthropic and Google `baseUrl` is the origin or gateway prefix without `/v1` or `/v1beta`.
