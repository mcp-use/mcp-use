# @mcp-use/agent

## 2.0.32

### Patch Changes

- 0fe5fa1: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
  - @mcp-use/client@2.7.0

## 2.0.32-canary.4

### Patch Changes

- Updated dependencies [13b723e]
  - @mcp-use/client@2.7.0-canary.4

## 2.0.32-canary.3

### Patch Changes

- Updated dependencies [9263a7e]
  - @mcp-use/client@2.7.0-canary.3

## 2.0.32-canary.2

### Patch Changes

- Updated dependencies [d011284]
  - @mcp-use/client@2.7.0-canary.2

## 2.0.32-canary.1

### Patch Changes

- Updated dependencies [8b23228]
- Updated dependencies [8b23228]
  - @mcp-use/client@2.7.0-canary.1

## 2.0.32-canary.0

### Patch Changes

- 834667a: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
- Updated dependencies [834667a]
  - @mcp-use/client@2.6.1-canary.0

## 2.0.31

### Patch Changes

- Updated dependencies [e1b912c]
  - @mcp-use/client@2.6.0

## 2.0.31-canary.0

### Patch Changes

- Updated dependencies [9e5940b]
  - @mcp-use/client@2.6.0-canary.0

## 2.0.30

### Patch Changes

- Updated dependencies [fa9140f]
  - @mcp-use/client@2.5.2

## 2.0.30-canary.0

### Patch Changes

- Updated dependencies [10d4a11]
  - @mcp-use/client@2.5.2-canary.0

## 2.0.29

### Patch Changes

- 9772cc9: The LangChain bridge's `"provider/model"` strings now split on the first slash, so model IDs that contain slashes (such as `groq/openai/gpt-oss-120b`) are accepted, matching the native `MCPAgent`. Inherited object property names such as `constructor` are no longer accepted as providers.
- 9772cc9: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.
- Updated dependencies [9772cc9]
  - @mcp-use/client@2.5.1

## 2.0.29-canary.1

### Patch Changes

- c3fea2f: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.
- Updated dependencies [c3fea2f]
  - @mcp-use/client@2.5.1-canary.0

## 2.0.29-canary.0

### Patch Changes

- 00ac7cc: The LangChain bridge's `"provider/model"` strings now split on the first slash, so model IDs that contain slashes (such as `groq/openai/gpt-oss-120b`) are accepted, matching the native `MCPAgent`. Inherited object property names such as `constructor` are no longer accepted as providers.

## 2.0.28

### Patch Changes

- Updated dependencies [626382e]
- Updated dependencies [626382e]
- Updated dependencies [626382e]
- Updated dependencies [626382e]
- Updated dependencies [626382e]
  - @mcp-use/client@2.5.0

## 2.0.28-canary.1

### Patch Changes

- Updated dependencies [0330529]
  - @mcp-use/client@2.5.0-canary.1

## 2.0.28-canary.0

### Patch Changes

- Updated dependencies [4f806d7]
- Updated dependencies [9e4210b]
- Updated dependencies [fd5900f]
- Updated dependencies [fd5900f]
  - @mcp-use/client@2.5.0-canary.0

## 2.0.27

### Patch Changes

- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
  - @mcp-use/client@2.4.6

## 2.0.27-canary.4

### Patch Changes

- Updated dependencies [620471f]
  - @mcp-use/client@2.4.6-canary.4

## 2.0.27-canary.3

### Patch Changes

- Updated dependencies [130bd44]
  - @mcp-use/client@2.4.6-canary.3

## 2.0.27-canary.2

### Patch Changes

- Updated dependencies [c4c27e0]
  - @mcp-use/client@2.4.6-canary.2

## 2.0.27-canary.1

### Patch Changes

- Updated dependencies [8adac01]
- Updated dependencies [db11d54]
  - @mcp-use/client@2.4.6-canary.1

## 2.0.27-canary.0

### Patch Changes

- Updated dependencies [00aa1a9]
  - @mcp-use/client@2.4.6-canary.0

## 2.0.26

### Patch Changes

- 5467242: Gemini tool calls now keep the `thoughtSignature` the model returns and send it back on the next turn of the tool loop. Gemini 3 models reject a replayed function call without its signature, so any agent or inspector chat that called a tool failed on the following request with a 400.

## 2.0.26-canary.0

### Patch Changes

- 5467242: Gemini tool calls now keep the `thoughtSignature` the model returns and send it back on the next turn of the tool loop. Gemini 3 models reject a replayed function call without its signature, so any agent or inspector chat that called a tool failed on the following request with a 400.

## 2.0.25

### Patch Changes

- e4ff892: `MCPAgent.stream()` now returns, and saves to conversation memory, only the final turn's text, the same as `run()`. Text the model wrote before calling a tool used to be glued onto the answer, for example `Let me check the files.The folder has a.ts.`. If the run is aborted after the model asks for a tool but before the tool runs, `stream()` now returns an empty answer, as `run()` does, instead of that preamble.
- e4ff892: Fix OpenAI Responses streaming never emitting tool-call args events

  `response.function_call_arguments.delta` and `...done` carry `item_id`, not
  `call_id`, so the buffer lookup never matched and neither `tool-call-args-delta`
  nor `tool-call-ready` was emitted. `MCPAgent.stream()` and `streamEvents()` now
  report AgentSteps for tool calls made through the OpenAI Responses provider.

- e4ff892: Fix `RemoteAgent.run` rejecting successful responses whose body has no `error` field. Error messages from a body with `error` or `status: "error"` now show the error (object errors as JSON) instead of `[object Object]`, without repeating the "Remote agent execution failed:" prefix. Remove the "failed to initialize" check, which could never match.
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
  - @mcp-use/client@2.4.5

## 2.0.25-canary.4

### Patch Changes

- Updated dependencies [d1999a0]
  - @mcp-use/client@2.4.5-canary.1

## 2.0.25-canary.3

### Patch Changes

- 2d7c986: Fix `RemoteAgent.run` rejecting successful responses whose body has no `error` field. Error messages from a body with `error` or `status: "error"` now show the error (object errors as JSON) instead of `[object Object]`, without repeating the "Remote agent execution failed:" prefix. Remove the "failed to initialize" check, which could never match.

## 2.0.25-canary.2

### Patch Changes

- Updated dependencies [e6e0e39]
  - @mcp-use/client@2.4.5-canary.0

## 2.0.25-canary.1

### Patch Changes

- de53e6f: `MCPAgent.stream()` now returns, and saves to conversation memory, only the final turn's text, the same as `run()`. Text the model wrote before calling a tool used to be glued onto the answer, for example `Let me check the files.The folder has a.ts.`. If the run is aborted after the model asks for a tool but before the tool runs, `stream()` now returns an empty answer, as `run()` does, instead of that preamble.

## 2.0.25-canary.0

### Patch Changes

- 91f70c0: Fix OpenAI Responses streaming never emitting tool-call args events

  `response.function_call_arguments.delta` and `...done` carry `item_id`, not
  `call_id`, so the buffer lookup never matched and neither `tool-call-args-delta`
  nor `tool-call-ready` was emitted. `MCPAgent.stream()` and `streamEvents()` now
  report AgentSteps for tool calls made through the OpenAI Responses provider.

## 2.0.24

### Patch Changes

- Updated dependencies [96b6aa5]
- Updated dependencies [96b6aa5]
  - @mcp-use/client@2.4.4

## 2.0.24-canary.1

### Patch Changes

- Updated dependencies [9ab2723]
  - @mcp-use/client@2.4.4-canary.1

## 2.0.24-canary.0

### Patch Changes

- Updated dependencies [b2f55fc]
  - @mcp-use/client@2.4.4-canary.0

## 2.0.23

### Patch Changes

- aa78231: Fall back to `"[no content]"` when tool result content is an empty string in Anthropic provider, preventing HTTP 400 Bad Request errors from the Anthropic Messages API.
- Updated dependencies [aa78231]
  - @mcp-use/client@2.4.3

## 2.0.23-canary.1

### Patch Changes

- Updated dependencies [c64b4d4]
  - @mcp-use/client@2.4.3-canary.0

## 2.0.23-canary.0

### Patch Changes

- bd6ee70: Fall back to `"[no content]"` when tool result content is an empty string in Anthropic provider, preventing HTTP 400 Bad Request errors from the Anthropic Messages API.

## 2.0.22

### Patch Changes

- Updated dependencies [6bf3a79]
  - @mcp-use/client@2.4.2

## 2.0.22-canary.0

### Patch Changes

- Updated dependencies [b3990f0]
  - @mcp-use/client@2.4.2-canary.0

## 2.0.21

### Patch Changes

- 24bf7b0: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

- Updated dependencies [24bf7b0]
  - @mcp-use/client@2.4.1

## 2.0.21-canary.0

### Patch Changes

- df6440c: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

- Updated dependencies [df6440c]
  - @mcp-use/client@2.4.1-canary.0

## 2.0.20

### Patch Changes

- cdf2cc6: Wrap array-valued Gemini tool results in an object so function responses satisfy the provider's request schema in streaming and non-streaming calls.
- cdf2cc6: `runToolLoopNonStreaming` now stops dispatching remaining tool calls in a turn when the `signal` is aborted, matching the cancellation behavior of `runToolLoop`.
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
  - @mcp-use/client@2.4.0

## 2.0.20-canary.4

### Patch Changes

- Updated dependencies [63b923e]
  - @mcp-use/client@2.4.0-canary.2

## 2.0.20-canary.3

### Patch Changes

- Updated dependencies [604b130]
  - @mcp-use/client@2.4.0-canary.1

## 2.0.20-canary.2

### Patch Changes

- 0d19df7: Wrap array-valued Gemini tool results in an object so function responses satisfy the provider's request schema in streaming and non-streaming calls.

## 2.0.20-canary.1

### Patch Changes

- b24607b: `runToolLoopNonStreaming` now stops dispatching remaining tool calls in a turn when the `signal` is aborted, matching the cancellation behavior of `runToolLoop`.

## 2.0.20-canary.0

### Patch Changes

- Updated dependencies [19a3d94]
  - @mcp-use/client@2.3.5-canary.0

## 2.0.19

### Patch Changes

- 7d71ef7: The `RunOptions.messages` docs now state that only the native local agent supports it. The LangChain agent (`@mcp-use/agent/langchain`) ignores `messages`; pass prior messages through `externalHistory` instead.
- Updated dependencies [7d71ef7]
- Updated dependencies [7d71ef7]
- Updated dependencies [7d71ef7]
  - @mcp-use/client@2.3.4

## 2.0.19-canary.3

### Patch Changes

- Updated dependencies [1a5dbe5]
  - @mcp-use/client@2.3.4-canary.2

## 2.0.19-canary.2

### Patch Changes

- aa20eef: The `RunOptions.messages` docs now state that only the native local agent supports it. The LangChain agent (`@mcp-use/agent/langchain`) ignores `messages`; pass prior messages through `externalHistory` instead.

## 2.0.19-canary.1

### Patch Changes

- Updated dependencies [a294830]
  - @mcp-use/client@2.3.4-canary.1

## 2.0.19-canary.0

### Patch Changes

- Updated dependencies [a7f5b34]
  - @mcp-use/client@2.3.4-canary.0

## 2.0.18

### Patch Changes

- Updated dependencies [4866186]
- Updated dependencies [4866186]
- Updated dependencies [4866186]
  - @mcp-use/client@2.3.3

## 2.0.18-canary.1

### Patch Changes

- Updated dependencies [6e6f391]
  - @mcp-use/client@2.3.3-canary.1

## 2.0.18-canary.0

### Patch Changes

- Updated dependencies [b906d63]
  - @mcp-use/client@2.3.3-canary.0

## 2.0.17

### Patch Changes

- b1bda25: Fix `maxSteps` passed to `run`, `stream` or `streamEvents` not limiting model calls. The budget is baked into `modelCallLimitMiddleware` when the executor is built, so a per-call value never reached it: `run` and `stream` dropped it entirely, and `streamEvents` wrote it to the instance without rebuilding anything. It now goes through the run context, which the middleware reads first, and the constructor value stays the default for later calls.
- b1bda25: Updated dependency `vitest` to `4.1.11`.
- b1bda25: Mark the `auth_token` alias deprecated on both `MCPServerConfig` types. v2 renamed it to `authToken` and nothing has read the snake-case spelling since, so setting it produces no `Authorization` header. The field stays for now so existing TypeScript consumers keep compiling, and editors flag it at the call site instead. Removal waits for the next major.
- Updated dependencies [b1bda25]
  - @mcp-use/client@2.3.2

## 2.0.17-canary.2

### Patch Changes

- e590397: Updated dependency `vitest` to `4.1.11`.

## 2.0.17-canary.1

### Patch Changes

- e213f5a: Fix `maxSteps` passed to `run`, `stream` or `streamEvents` not limiting model calls. The budget is baked into `modelCallLimitMiddleware` when the executor is built, so a per-call value never reached it: `run` and `stream` dropped it entirely, and `streamEvents` wrote it to the instance without rebuilding anything. It now goes through the run context, which the middleware reads first, and the constructor value stays the default for later calls.
- 76a7973: Mark the `auth_token` alias deprecated on both `MCPServerConfig` types. v2 renamed it to `authToken` and nothing has read the snake-case spelling since, so setting it produces no `Authorization` header. The field stays for now so existing TypeScript consumers keep compiling, and editors flag it at the call site instead. Removal waits for the next major.

## 2.0.17-canary.0

### Patch Changes

- Updated dependencies [6f818f8]
  - @mcp-use/client@2.3.2-canary.0

## 2.0.16

### Patch Changes

- 485c79c: Fix OpenRouter BYOK requests to OpenAI models returning neither a model response nor an actionable provider error by routing those models through the Responses API.
- Updated dependencies [485c79c]
- Updated dependencies [485c79c]
- Updated dependencies [485c79c]
- Updated dependencies [485c79c]
  - @mcp-use/client@2.3.1

## 2.0.16-canary.4

### Patch Changes

- c1ad74e: Fix OpenRouter BYOK requests to OpenAI models returning neither a model response nor an actionable provider error by routing those models through the Responses API.

## 2.0.16-canary.3

### Patch Changes

- Updated dependencies [4740f9b]
  - @mcp-use/client@2.3.1-canary.3

## 2.0.16-canary.2

### Patch Changes

- Updated dependencies [6e6de8b]
  - @mcp-use/client@2.3.1-canary.2

## 2.0.16-canary.1

### Patch Changes

- Updated dependencies [ce6b9e1]
  - @mcp-use/client@2.3.1-canary.1

## 2.0.16-canary.0

### Patch Changes

- Updated dependencies [322a6d3]
  - @mcp-use/client@2.3.1-canary.0

## 2.0.15

### Patch Changes

- Updated dependencies [73aecd4]
  - @mcp-use/client@2.3.0

## 2.0.15-canary.0

### Patch Changes

- Updated dependencies [eacd9a9]
  - @mcp-use/client@2.3.0-canary.0

## 2.0.14

### Patch Changes

- Updated dependencies [8c619f2]
  - @mcp-use/client@2.2.5

## 2.0.14-canary.0

### Patch Changes

- Updated dependencies [8c619f2]
  - @mcp-use/client@2.2.5-canary.0

## 2.0.13

### Patch Changes

- Updated dependencies [5e7e350]
  - @mcp-use/client@2.2.4

## 2.0.13-canary.0

### Patch Changes

- Updated dependencies [b951f1f]
  - @mcp-use/client@2.2.4-canary.0

## 2.0.12

### Patch Changes

- Updated dependencies [32da345]
- Updated dependencies [32da345]
  - @mcp-use/client@2.2.3

## 2.0.12-canary.1

### Patch Changes

- Updated dependencies [676902b]
  - @mcp-use/client@2.2.3-canary.1

## 2.0.12-canary.0

### Patch Changes

- Updated dependencies [0eca6f2]
  - @mcp-use/client@2.2.3-canary.0

## 2.0.11

### Patch Changes

- Updated dependencies [82772dc]
  - @mcp-use/client@2.2.2

## 2.0.11-canary.0

### Patch Changes

- Updated dependencies [fed8d64]
  - @mcp-use/client@2.2.2-canary.0

## 2.0.10

### Patch Changes

- Updated dependencies [f2f4fdb]
  - @mcp-use/client@2.2.1

## 2.0.10-canary.0

### Patch Changes

- Updated dependencies [45dd7f2]
  - @mcp-use/client@2.2.1-canary.0

## 2.0.9

### Patch Changes

- Updated dependencies [1af9beb]
  - @mcp-use/client@2.2.0

## 2.0.9-canary.0

### Patch Changes

- Updated dependencies [3461646]
  - @mcp-use/client@2.2.0-canary.0

## 2.0.8

### Patch Changes

- d0107b3: Count Anthropic cache tokens in usage totals, and stop `message_delta` erasing the input and cache counters captured at `message_start`. Anthropic reports `cache_read_input_tokens` and `cache_creation_input_tokens` outside `input_tokens` and bills all of them, so a total of input plus output undercounts what the call cost. OpenAI's cached tokens sit inside `prompt_tokens`, so they are left alone.

## 2.0.8-canary.0

### Patch Changes

- 0833b32: Count Anthropic cache tokens in usage totals, and stop `message_delta` erasing the input and cache counters captured at `message_start`. Anthropic reports `cache_read_input_tokens` and `cache_creation_input_tokens` outside `input_tokens` and bills all of them, so a total of input plus output undercounts what the call cost. OpenAI's cached tokens sit inside `prompt_tokens`, so they are left alone.

## 2.0.7

### Patch Changes

- Updated dependencies [bdd8ec8]
  - @mcp-use/client@2.1.5

## 2.0.7-canary.0

### Patch Changes

- Updated dependencies [bdd8ec8]
  - @mcp-use/client@2.1.5-canary.0

## 2.0.6

### Patch Changes

- Updated dependencies [6343150]
- Updated dependencies [c9c944b]
  - @mcp-use/client@2.1.4

## 2.0.6-canary.1

### Patch Changes

- Updated dependencies [6343150]
  - @mcp-use/client@2.1.4-canary.1

## 2.0.6-canary.0

### Patch Changes

- Updated dependencies [c9c944b]
  - @mcp-use/client@2.1.4-canary.0

## 2.0.5

### Patch Changes

- Updated dependencies [aba4346]
- Updated dependencies [aba4346]
  - @mcp-use/client@2.1.3

## 2.0.5-canary.1

### Patch Changes

- Updated dependencies [0e65b00]
  - @mcp-use/client@2.1.3-canary.1

## 2.0.5-canary.0

### Patch Changes

- Updated dependencies [77ceb91]
  - @mcp-use/client@2.1.3-canary.0

## 2.0.4

### Patch Changes

- Updated dependencies [4104309]
  - @mcp-use/client@2.1.2

## 2.0.4-canary.0

### Patch Changes

- Updated dependencies [f18ba62]
  - @mcp-use/client@2.1.2-canary.0

## 2.0.3

### Patch Changes

- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
  - @mcp-use/client@2.1.1

## 2.0.3-canary.4

### Patch Changes

- Updated dependencies [b4caaa3]
  - @mcp-use/client@2.1.1-canary.4

## 2.0.3-canary.3

### Patch Changes

- Updated dependencies [e7ca969]
  - @mcp-use/client@2.1.1-canary.3

## 2.0.3-canary.2

### Patch Changes

- Updated dependencies [6c310bf]
  - @mcp-use/client@2.1.1-canary.2

## 2.0.3-canary.1

### Patch Changes

- Updated dependencies [c5262c9]
  - @mcp-use/client@2.1.1-canary.1

## 2.0.3-canary.0

### Patch Changes

- Updated dependencies [1c3e40b]
  - @mcp-use/client@2.1.1-canary.0

## 2.0.2

### Patch Changes

- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

- Updated dependencies [60eb3ac]
- Updated dependencies [792e8eb]
- Updated dependencies [52f535c]
- Updated dependencies [6985d78]
- Updated dependencies [2daf9c9]
  - @mcp-use/client@2.1.0

## 2.0.2-canary.5

### Patch Changes

- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

- Updated dependencies [60eb3ac]
- Updated dependencies [792e8eb]
- Updated dependencies [819ef5b]
- Updated dependencies [52f535c]
- Updated dependencies [6985d78]
- Updated dependencies [2daf9c9]
  - @mcp-use/client@2.1.0-canary.5

## 2.0.2-canary.4

### Patch Changes

- Updated dependencies [792e8eb]
  - @mcp-use/client@2.1.0-canary.4

## 2.0.2-canary.3

### Patch Changes

- Updated dependencies [819ef5b]
- Updated dependencies [2daf9c9]
  - @mcp-use/client@2.1.0-canary.3

## 2.0.2-canary.2

### Patch Changes

- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

- Updated dependencies [6985d78]
  - @mcp-use/client@2.0.2-canary.2

## 2.0.2-canary.1

### Patch Changes

- Updated dependencies [60eb3ac]
  - @mcp-use/client@2.0.2-canary.1

## 2.0.2-canary.0

### Patch Changes

- Updated dependencies [52f535c]
  - @mcp-use/client@2.0.2-canary.0

## 2.0.1

### Patch Changes

- Updated dependencies [33e30cb]
- Updated dependencies [33e30cb]
  - @mcp-use/client@2.0.1

## 2.0.1-canary.1

### Patch Changes

- Updated dependencies [f5a765f]
  - @mcp-use/client@2.0.1-canary.1

## 2.0.1-canary.0

### Patch Changes

- Updated dependencies [4ea75fd]
  - @mcp-use/client@2.0.1-canary.0

## 2.0.0

### Major Changes

- a9ba017: Migrate the client stack to the official MCP TypeScript SDK v2 (`@modelcontextprotocol/client@2.0.0-beta.2`).
  - `@mcp-use/client` now depends on `@modelcontextprotocol/client` instead of `@modelcontextprotocol/sdk`. Both `@mcp-use/client` and `@mcp-use/agent` are ESM-only (Node 22.22.2+); CommonJS `require()` entry points and builds are no longer published. All connectors, sessions, OAuth, and the React `useMcp` hook were ported to the v2 API surface (method-string handlers, `SdkHttpError`/`SdkError`, `OAuthError`, `Headers`, `client/stdio` subpath).
  - Automatic protocol negotiation: HTTP connections default to `versionNegotiation: "auto"` (probe with `server/discover`, transparently falling back to the 2025 `initialize` handshake against v1 servers); stdio defaults to the SDK's v1 mode. The negotiated generation/version is exposed on the connection and `useMcp` result as `protocolEra: "legacy" | "modern"` and `protocolVersion`.
  - OAuth: consolidated `OAuthError`, issuer-stamp round-tripping, `discoveryState()` / `saveDiscoveryState()`, and `iss` validation on the callback (SEP-2352 / RFC 9207).
  - The root `@mcp-use/client` export now selects a browser-safe HTTP implementation outside Node and a Node-enabled implementation under Node. `@mcp-use/client/browser`, `@mcp-use/client/auth`, and `@mcp-use/client/auth/node` were removed; use the root `MCPClient`, `createOAuthProvider`, and React entry instead.
  - Breaking: the Node root entry no longer re-exports `BrowserOAuthClientProvider`, `BrowserOAuthOptions`, or `onMcpAuthorization` (those pull browser/`localStorage` code into the Node graph). Import them from `@mcp-use/client` in a browser bundler (default export condition) or from `@mcp-use/client/react` for the callback helper.
  - `MCPClient.connect()` / `createSession()` auto-provisions OAuth for HTTP servers (via the entry’s `createOAuthProvider`) when no bearer/`authProvider` is set, completes the 401 → consent dance, and retries. Pass `oauth` options or `oauth: false` on the server config; `authProvider` remains an escape hatch. The CLI connect path uses this instead of hand-wiring `NodeOAuthClientProvider`.
  - Breaking: removed v1 aliases (`samplingCallback`, `elicitationCallback`, `auth_token`, `customHeaders`, `clientConfig`, `debug`, `BrowserTelemetry`, and `ResourceTemplate`). Use `onSampling`, `onElicitation`, `authToken`, `headers`, `clientInfo`, `logLevel`, `Telemetry`, and `ResourceTemplateType`.
  - Dependency slimming: removed `posthog-js` / `posthog-node` in favor of a `fetch`-only PostHog capture (no SDK), and dropped `@modelcontextprotocol/ext-apps` (a single MIME-type constant was inlined). `@mcp-use/client` now has a single runtime dependency (`@modelcontextprotocol/client`).
  - The v2 packages use commit-pinned MCP SDK preview builds required by this beta; `@mcp-use/agent` no longer carries the unused v1 `@modelcontextprotocol/sdk`.
  - Runtime verification now covers Node, Deno, browser, and React against real v1 and v2 servers. Browser fetch is explicitly bound, Deno logging does not require env permission, and `useMcp` reaches `ready` only after normalized metadata is populated.
  - Client examples now run against a four-server matrix (official SDK stateful v1/stateless v2 plus mcp-use v1/v2 servers with MCP Apps) and cover notifications, roots, sampling, elicitation, completion, capability negotiation, OAuth, and rendered widgets. HTTP/stdio config now forwards initial roots, SDK client options, default request options, and HTTP connection timeouts to connectors.
  - Fixed legacy Streamable HTTP reverse RPC and notifications: streaming responses are no longer consumed by request logging, and sampling/elicitation use the active request transport. The v2 client auto-opens list-change subscriptions and preserves progress across MRTR retry rounds.
  - `McpClientProvider` now propagates negotiated v1/v2 metadata, auth state, resource templates, and reverse-request queues consistently. Its configured display label is now `displayName`; `name` remains the negotiated server identity.
  - React connections are HTTP-only, reconnect automatically, suppress console logging, and wait for explicit OAuth authentication by default. `clientOptions.capabilities.views: true` advertises MCP Apps support without hand-writing extension capabilities.
  - OAuth and transport proxies now preserve the upstream MCP URL as the SDK resource identity. Removed metadata/resource rewrite shims and gateway-derived OAuth URLs; MCP and OAuth bytes use separate injected fetch adapters.
  - Browser OAuth supports CIMD through `clientMetadataUrl`, keeps DCR as SDK-managed compatibility fallback, stores credentials per authorization-server issuer, and rejects browser client secrets.
  - The Inspector OAuth BFF now binds requests to SDK-discovered metadata/endpoints, fails closed on SSRF/private targets and redirects, caps bodies/timeouts, strips unsafe headers, and restricts CORS origins.
  - Breaking: `@mcp-use/client` and `@mcp-use/agent` are ESM-only. Use ESM `import` or dynamic `import()` from a CommonJS host; direct `require()` is unsupported. The client no longer re-exports Zod `*Schema` constants (use `isSpecType` / `specTypeSchemas`). The exported `telFetch` is now a plain non-throwing `fetch` wrapper `(url, init) => Promise<void>` (previously a PostHog `fetch` override). Removed the vendored `JSONSchemaToZod` helper — use Zod 4's native `z.fromJSONSchema()` instead.
  - The inspector and CLI were updated to consume the v2 client; the CLI gains a `--negotiate` flag on `client connect`. The CLI binary is now ESM (`dist/index.js`) since `@mcp-use/client` is ESM-only (`npx mcp-use` is unaffected).
  - Internal `@mcp-use/client` src layout reorganized into semantic folders (`transport/`, flat root client API, `code-mode/`, slim `auth/`, collapsed `react/`); public package exports (`.` and `./react`) and symbol names are unchanged.

### Minor Changes

- 585c254: Default `autoInitialize` to on in simplified mode so `run()` works without a manual `initialize()` call. Drop the `@mcp-use/agent/browser` entry — use `@mcp-use/agent` in Node and the browser. Remove `chalk` and `cli-highlight` (pretty terminal output uses a small inline ANSI helper). Re-export `MCPAgent` from `@mcp-use/agent/langchain`, add package examples, and clarify install docs (`@mcp-use/client` is a dependency; `/langchain` is a subpath).

### Patch Changes

- 3180df7: Make `@mcp-use/agent` ESM-only for v2. The root, browser, and LangChain entry points no longer publish CommonJS builds or advertise `require()` conditions; use ESM `import` or dynamic `import()` from a CommonJS host.
- 3aca19c: Prefer Bun over Yarn in the scaffold CLI and docs, and make production source maps opt-in.

  **mcp-use**
  - Add `--source-maps` so `mcp-use build` emits source maps only when requested (server and view bundles default to no maps).
  - Widen `NextConfigLike` with an index signature so `withMcpUse` accepts arbitrary Next.js config fields.

  **create-mcp-use-app**
  - Replace `--yarn` with `--bun`, detect Bun from the user agent, and install/run with Bun when selected.

  **@mcp-use/agent / @mcp-use/client**
  - Point missing-optional-dependency errors at npm, pnpm, or Bun instead of Yarn.

  **@mcp-use/inspector**
  - Drop Yarn-specific install/lint scripts from the package scripts surface.

- f06deff: Harden the v2 beta release train and package boundaries before GA.
  - Reject prerelease plans that would reuse or lag an npm beta version, and keep Inspector versioned with the exact `mcp-use` beta it supports.
  - Use the modern Langfuse LangChain adapter so the Agent's optional LangChain and observability peers resolve together.
  - Keep Inspector framework peers optional for standalone installs and refresh public v2 server and MCP Apps documentation.

- b4c192e: Enable localhost managed inspector chat via browser MCPAgent and the cloud LLM proxy. Anonymous users must sign in; authenticated usage draws from Autumn `llm_tokens` credits.
- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- 95d286e: Replace the transitive `pkg.pr.new` MCP v2 preview dependencies with registry-published SDK beta packages and the temporary npm build of ext-apps PR #720.
- f3ec4c5: Update the official MCP split SDK dependencies and the temporary ext-apps PR #720 build to stable 2.0.0 releases.
- 3294086: Stream partial tool-call arguments into the Inspector drawer and MCP App view while the model is generating them. Anthropic tool requests now opt into eager input streaming, partial JSON healing handles code and SVG strings correctly, hosted chat accepts tool-call start/delta frames, and the view host no longer overwrites newer partial input with a stale complete-input notification.
- 8d856b6: Export the public option, event, adapter, provider, server-manager, and observability types referenced by the agent entrypoints.
- Updated dependencies [c878835]
- Updated dependencies [3aca19c]
- Updated dependencies [24d2024]
- Updated dependencies [a9ba017]
- Updated dependencies [ac3d1eb]
- Updated dependencies [0d9dd27]
- Updated dependencies [bef150a]
- Updated dependencies [f3fc8da]
- Updated dependencies [eedeb4f]
- Updated dependencies [a3d8591]
- Updated dependencies [c7accd6]
- Updated dependencies [7826695]
- Updated dependencies [b47e268]
- Updated dependencies [1579839]
- Updated dependencies [95d286e]
- Updated dependencies [f3ec4c5]
- Updated dependencies [da86879]
- Updated dependencies [3294086]
- Updated dependencies [be2dd8e]
- Updated dependencies [a6ec149]
- Updated dependencies [f259641]
  - @mcp-use/client@2.0.0

## 2.0.0-beta.22

### Patch Changes

- f06deff: Harden the v2 beta release train and package boundaries before GA.
  - Reject prerelease plans that would reuse or lag an npm beta version, and keep Inspector versioned with the exact `mcp-use` beta it supports.
  - Use the modern Langfuse LangChain adapter so the Agent's optional LangChain and observability peers resolve together.
  - Keep Inspector framework peers optional for standalone installs and refresh public v2 server and MCP Apps documentation.

## 2.0.0-beta.21

### Patch Changes

- Updated dependencies [a6ec149]
  - @mcp-use/client@2.0.0-beta.18

## 2.0.0-beta.20

### Patch Changes

- f3ec4c5: Update the official MCP split SDK dependencies and the temporary ext-apps PR #720 build to stable 2.0.0 releases.
- Updated dependencies [f3ec4c5]
  - @mcp-use/client@2.0.0-beta.17

## 2.0.0-beta.19

### Patch Changes

- 8d856b6: Export the public option, event, adapter, provider, server-manager, and observability types referenced by the agent entrypoints.

## 2.0.0-beta.18

### Minor Changes

- 585c254: Default `autoInitialize` to on in simplified mode so `run()` works without a manual `initialize()` call. Drop the `@mcp-use/agent/browser` entry — use `@mcp-use/agent` in Node and the browser. Remove `chalk` and `cli-highlight` (pretty terminal output uses a small inline ANSI helper). Re-export `MCPAgent` from `@mcp-use/agent/langchain`, add package examples, and clarify install docs (`@mcp-use/client` is a dependency; `/langchain` is a subpath).

## 2.0.0-beta.17

### Patch Changes

- Updated dependencies [be2dd8e]
  - @mcp-use/client@2.0.0-beta.16

## 2.0.0-beta.16

### Patch Changes

- Updated dependencies [da86879]
  - @mcp-use/client@2.0.0-beta.15

## 2.0.0-beta.15

### Patch Changes

- Updated dependencies [24d2024]
  - @mcp-use/client@2.0.0-beta.14

## 2.0.0-beta.14

### Patch Changes

- Updated dependencies [ac3d1eb]
  - @mcp-use/client@2.0.0-beta.13

## 2.0.0-beta.13

### Patch Changes

- 95d286e: Replace the transitive `pkg.pr.new` MCP v2 preview dependencies with registry-published SDK beta packages and the temporary npm build of ext-apps PR #720.
- Updated dependencies [95d286e]
  - @mcp-use/client@2.0.0-beta.12

## 2.0.0-beta.12

### Patch Changes

- Updated dependencies [eedeb4f]
  - @mcp-use/client@2.0.0-beta.11

## 2.0.0-beta.11

### Patch Changes

- Updated dependencies [a3d8591]
  - @mcp-use/client@2.0.0-beta.10

## 2.0.0-beta.10

### Patch Changes

- Updated dependencies [f3fc8da]
  - @mcp-use/client@2.0.0-beta.9

## 2.0.0-beta.9

### Patch Changes

- 3aca19c: Prefer Bun over Yarn in the scaffold CLI and docs, and make production source maps opt-in.

  **mcp-use**
  - Add `--source-maps` so `mcp-use build` emits source maps only when requested (server and view bundles default to no maps).
  - Widen `NextConfigLike` with an index signature so `withMcpUse` accepts arbitrary Next.js config fields.

  **create-mcp-use-app**
  - Replace `--yarn` with `--bun`, detect Bun from the user agent, and install/run with Bun when selected.

  **@mcp-use/agent / @mcp-use/client**
  - Point missing-optional-dependency errors at npm, pnpm, or Bun instead of Yarn.

  **@mcp-use/inspector**
  - Drop Yarn-specific install/lint scripts from the package scripts surface.

- Updated dependencies [3aca19c]
  - @mcp-use/client@2.0.0-beta.8

## 2.0.0-beta.8

### Patch Changes

- Updated dependencies [bef150a]
  - @mcp-use/client@2.0.0-beta.7

## 2.0.0-beta.7

### Patch Changes

- Updated dependencies [7826695]
  - @mcp-use/client@2.0.0-beta.6

## 2.0.0-beta.6

### Patch Changes

- Updated dependencies [c878835]
  - @mcp-use/client@2.0.0-beta.5

## 2.0.0-beta.5

### Patch Changes

- 3294086: Stream partial tool-call arguments into the Inspector drawer and MCP App view while the model is generating them. Anthropic tool requests now opt into eager input streaming, partial JSON healing handles code and SVG strings correctly, hosted chat accepts tool-call start/delta frames, and the view host no longer overwrites newer partial input with a stale complete-input notification.
- Updated dependencies [3294086]
  - @mcp-use/client@2.0.0-beta.4

## 2.0.0-beta.4

### Patch Changes

- 3180df7: Make `@mcp-use/agent` ESM-only for v2. The root, browser, and LangChain entry points no longer publish CommonJS builds or advertise `require()` conditions; use ESM `import` or dynamic `import()` from a CommonJS host.

## 2.0.0-beta.3

### Patch Changes

- Updated dependencies [f259641]
  - @mcp-use/client@2.0.0-beta.3

## 2.0.0-beta.2

### Patch Changes

- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- Updated dependencies [b47e268]
- Updated dependencies [1579839]
  - @mcp-use/client@2.0.0-beta.2

## 2.0.0-beta.1

### Patch Changes

- Updated dependencies [c7accd6]
  - @mcp-use/client@2.0.0-beta.1

## 2.0.0-beta.0

### Major Changes

- a9ba017: Migrate the client stack to the official MCP TypeScript SDK v2 (`@modelcontextprotocol/client@2.0.0-beta.2`).
  - `@mcp-use/client` now depends on `@modelcontextprotocol/client` instead of `@modelcontextprotocol/sdk`, and is ESM-only (Node 20+). All connectors, sessions, OAuth, and the React `useMcp` hook were ported to the v2 API surface (method-string handlers, `SdkHttpError`/`SdkError`, `OAuthError`, `Headers`, `client/stdio` subpath).
  - Automatic protocol negotiation: HTTP connections default to `versionNegotiation: "auto"` (probe with `server/discover`, transparently falling back to the 2025 `initialize` handshake against v1 servers); stdio defaults to the SDK's v1 mode. The negotiated generation/version is exposed on the connection and `useMcp` result as `protocolEra: "legacy" | "modern"` and `protocolVersion`.
  - OAuth: consolidated `OAuthError`, issuer-stamp round-tripping, `discoveryState()` / `saveDiscoveryState()`, and `iss` validation on the callback (SEP-2352 / RFC 9207).
  - The root `@mcp-use/client` export now selects a browser-safe HTTP implementation outside Node and a Node-enabled implementation under Node. `@mcp-use/client/browser`, `@mcp-use/client/auth`, and `@mcp-use/client/auth/node` were removed; use the root `MCPClient`, `createOAuthProvider`, and React entry instead.
  - Breaking: the Node root entry no longer re-exports `BrowserOAuthClientProvider`, `BrowserOAuthOptions`, or `onMcpAuthorization` (those pull browser/`localStorage` code into the Node graph). Import them from `@mcp-use/client` in a browser bundler (default export condition) or from `@mcp-use/client/react` for the callback helper.
  - `MCPClient.connect()` / `createSession()` auto-provisions OAuth for HTTP servers (via the entry’s `createOAuthProvider`) when no bearer/`authProvider` is set, completes the 401 → consent dance, and retries. Pass `oauth` options or `oauth: false` on the server config; `authProvider` remains an escape hatch. The CLI connect path uses this instead of hand-wiring `NodeOAuthClientProvider`.
  - Breaking: removed v1 aliases (`samplingCallback`, `elicitationCallback`, `auth_token`, `customHeaders`, `clientConfig`, `debug`, `BrowserTelemetry`, and `ResourceTemplate`). Use `onSampling`, `onElicitation`, `authToken`, `headers`, `clientInfo`, `logLevel`, `Telemetry`, and `ResourceTemplateType`.
  - Dependency slimming: removed `posthog-js` / `posthog-node` in favor of a `fetch`-only PostHog capture (no SDK), and dropped `@modelcontextprotocol/ext-apps` (a single MIME-type constant was inlined). `@mcp-use/client` now has a single runtime dependency (`@modelcontextprotocol/client`).
  - The v2 packages use commit-pinned MCP SDK preview builds required by this beta; `@mcp-use/agent` no longer carries the unused v1 `@modelcontextprotocol/sdk`.
  - Runtime verification now covers Node, Deno, browser, and React against real v1 and v2 servers. Browser fetch is explicitly bound, Deno logging does not require env permission, and `useMcp` reaches `ready` only after normalized metadata is populated.
  - Client examples now run against a four-server matrix (official SDK stateful v1/stateless v2 plus mcp-use v1/v2 servers with MCP Apps) and cover notifications, roots, sampling, elicitation, completion, capability negotiation, OAuth, and rendered widgets. HTTP/stdio config now forwards initial roots, SDK client options, default request options, and HTTP connection timeouts to connectors.
  - Fixed legacy Streamable HTTP reverse RPC and notifications: streaming responses are no longer consumed by request logging, and sampling/elicitation use the active request transport. The v2 client auto-opens list-change subscriptions and preserves progress across MRTR retry rounds.
  - `McpClientProvider` now propagates negotiated v1/v2 metadata, auth state, resource templates, and reverse-request queues consistently. Its configured display label is now `displayName`; `name` remains the negotiated server identity.
  - React connections are HTTP-only, reconnect automatically, suppress console logging, and wait for explicit OAuth authentication by default. `clientOptions.capabilities.views: true` advertises MCP Apps support without hand-writing extension capabilities.
  - OAuth and transport proxies now preserve the upstream MCP URL as the SDK resource identity. Removed metadata/resource rewrite shims and gateway-derived OAuth URLs; MCP and OAuth bytes use separate injected fetch adapters.
  - Browser OAuth supports CIMD through `clientMetadataUrl`, keeps DCR as SDK-managed compatibility fallback, stores credentials per authorization-server issuer, and rejects browser client secrets.
  - The Inspector OAuth BFF now binds requests to SDK-discovered metadata/endpoints, fails closed on SSRF/private targets and redirects, caps bodies/timeouts, strips unsafe headers, and restricts CORS origins.
  - Breaking: `@mcp-use/client` is ESM-only and no longer re-exports Zod `*Schema` constants (use `isSpecType` / `specTypeSchemas`). The exported `telFetch` is now a plain non-throwing `fetch` wrapper `(url, init) => Promise<void>` (previously a PostHog `fetch` override). Removed the vendored `JSONSchemaToZod` helper — use Zod 4's native `z.fromJSONSchema()` instead.
  - The inspector and CLI were updated to consume the v2 client; the CLI gains a `--negotiate` flag on `client connect`. The CLI binary is now ESM (`dist/index.js`) since `@mcp-use/client` is ESM-only (`npx mcp-use` is unaffected).
  - Internal `@mcp-use/client` src layout reorganized into semantic folders (`transport/`, flat root client API, `code-mode/`, slim `auth/`, collapsed `react/`); public package exports (`.` and `./react`) and symbol names are unchanged.

### Patch Changes

- b4c192e: Enable localhost managed inspector chat via browser MCPAgent and the cloud LLM proxy. Anonymous users must sign in; authenticated usage draws from Autumn `llm_tokens` credits.
- Updated dependencies [a9ba017]
- Updated dependencies [0d9dd27]
  - @mcp-use/client@2.0.0-beta.0
