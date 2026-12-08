---
"@mcp-use/client": minor
---

Add a kosa8 code-mode executor next to E2B. `codeMode: { executor: "kosa8", executorOptions: { apiKey } }` runs generated code in a kosa8 Cloud microVM, proxying tool calls back to the host the same way the E2B executor does.

The E2B and kosa8 executors now share a `RemoteSandboxCodeExecutor` base class that owns the shim, the host tool-call bridge and the sandbox lifecycle, so a new remote provider only supplies its template and its lazy dependency import. `ExecutionResult` is also re-exported from the package root for custom executors.
