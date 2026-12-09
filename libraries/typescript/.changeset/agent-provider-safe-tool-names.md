---
"@mcp-use/agent": patch
---

The LangChain and native adapters now expose MCP tools under names that LLM providers accept (`^[a-zA-Z0-9_-]{1,64}$`). MCP allows characters such as `.` and `/` in tool names (`github.search_issues`, `files/read`), and older servers may use non-ASCII names; these were sent as is, so OpenAI and Anthropic rejected the whole request. Invalid characters now become `_`, names are shortened to fit, and a name with no usable characters becomes `tool`. Names that were already valid are unchanged, and calls still go to the server under the original MCP name.
