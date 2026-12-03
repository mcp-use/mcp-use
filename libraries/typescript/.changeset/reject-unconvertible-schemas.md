---
"mcp-use": patch
---

Reject a tool `inputSchema` or `outputSchema`, or a prompt `schema`, that cannot be represented as JSON Schema (for example `z.date()` or `z.bigint()`) when it is registered, with an error naming the tool or prompt. Before, registration succeeded and every `tools/list` or `prompts/list` request then failed with a -32603 error that named neither.
