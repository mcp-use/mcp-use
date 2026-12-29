# @mcp-use/client

## 2.7.0

### Minor Changes

- 0fe5fa1: Support experimental MCP Tasks. `callTool` now waits for a tool that answers with a task and returns its final result. Pass `onTask` to follow progress. The Inspector shows the status of a running task, and `mcp-use client <server> tools call <tool> --timeout <ms>` limits the whole task.
- 0fe5fa1: Run tools, track tasks, answer elicitation requests inline, cancel work and rerun with edited arguments in the Inspector's Tasks tab. Use `onTaskElicitation` to handle input for a specific tool call in the client.

### Patch Changes

- 0fe5fa1: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
- 0fe5fa1: Discard late input after task cancellation and keep long deadlines active while waiting for progress callbacks. Clarify that the screenshot timeout applies to the tool call and readiness polling.
- 0fe5fa1: Keep progress updates in order across handles on the same server instance. Report working task IDs before the first poll and enforce the total deadline even when the server returns a late result. The Inspector retains up to 100 finished runs per server and 200 activity entries per run, keeping active runs available.
- 0fe5fa1: Follow MCP Tasks even with a manually declared Tasks capability. Cancel active work when a progress or input callback fails, and reject task lookups after server shutdown. Clarify the screenshot timeout and the lifetime of Inspector run history.

## 2.7.0-canary.4

### Patch Changes

- 13b723e: Discard late input after task cancellation and keep long deadlines active while waiting for progress callbacks. Clarify that the screenshot timeout applies to the tool call and readiness polling.

## 2.7.0-canary.3

### Patch Changes

- 9263a7e: Keep progress updates in order across handles on the same server instance. Report working task IDs before the first poll and enforce the total deadline even when the server returns a late result. The Inspector retains up to 100 finished runs per server and 200 activity entries per run, keeping active runs available.

## 2.7.0-canary.2

### Patch Changes

- d011284: Follow MCP Tasks even with a manually declared Tasks capability. Cancel active work when a progress or input callback fails, and reject task lookups after server shutdown. Clarify the screenshot timeout and the lifetime of Inspector run history.

## 2.7.0-canary.1

### Minor Changes

- 8b23228: Support experimental MCP Tasks. `callTool` now waits for a tool that answers with a task and returns its final result. Pass `onTask` to follow progress. The Inspector shows the status of a running task, and `mcp-use client <server> tools call <tool> --timeout <ms>` limits the whole task.
- 8b23228: Run tools, track tasks, answer elicitation requests inline, cancel work and rerun with edited arguments in the Inspector's Tasks tab. Use `onTaskElicitation` to handle input for a specific tool call in the client.

## 2.6.1-canary.0

### Patch Changes

- 834667a: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).

## 2.6.0

### Minor Changes

- e1b912c: Install client extensions through `clientOptions.extensions` and import `ClientExtension` and `ClientExtensionContext` from `@mcp-use/client`. Events and UI extensions can supply their own capability settings. Use `connection.skills` to load a full catalog and verify file contents. The existing Skills helpers still support older servers and custom connectors.

  React clients refresh Skills on resource changes when the server advertises support. The Inspector enables `probeSkillsOnResourceChange` under `mcp-use dev` so hot reload can discover the first skill without reconnecting.

## 2.6.0-canary.0

### Minor Changes

- 9e5940b: Install client extensions through `clientOptions.extensions` and import `ClientExtension` and `ClientExtensionContext` from `@mcp-use/client`. Events and UI extensions can supply their own capability settings. Use `connection.skills` to load a full catalog and verify file contents. The existing Skills helpers still support older servers and custom connectors.

  React clients refresh Skills on resource changes when the server advertises support. The Inspector enables `probeSkillsOnResourceChange` under `mcp-use dev` so hot reload can discover the first skill without reconnecting.

## 2.5.2

### Patch Changes

- fa9140f: Fix OAuth discovery for MCP servers behind Cloudflare Access Managed OAuth and other servers that advertise a custom protected-resource metadata URL in their authentication challenge.

## 2.5.2-canary.0

### Patch Changes

- 10d4a11: Fix OAuth discovery for MCP servers behind Cloudflare Access Managed OAuth and other servers that advertise a custom protected-resource metadata URL in their authentication challenge.

## 2.5.1

### Patch Changes

- 9772cc9: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.

## 2.5.1-canary.0

### Patch Changes

- c3fea2f: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.

## 2.5.0

### Minor Changes

- 626382e: MCP Events: `server.event()` with `emit(data, { eventId })`, served in two dialects chosen per request: ChatGPT's (webhook) and the official `io.modelcontextprotocol/events` extension (webhook and `events/poll`, `notifications/events/list_changed`, `Mcp-Name`/`Mcp-Param-*` validation, SEP error codes). Callback verification, Standard Webhooks signing with retries, memory, file (`mcp-use dev`) and Upstash REST storage (`mcp-use/events`), client poll, subscribe and webhook receiver helpers (`@mcp-use/client/events`) and `useMcpEvent` (`@mcp-use/client/react`), the Inspector Events tab, and `mcp-use client <server> events` and `mcp-use events subscriptions` CLI commands.
- 626382e: MCP Events are experimental and may change in a minor release. Event filters now see the subscriber: `match(ctx, event, args)` (replacing `matches(args, data)`) for webhook delivery and `events/poll`; a new `onSubscribe(ctx, args)` hook receives `ctx.principal` and `ctx.userId` for webhook subscriptions and `events/poll`. Throw `new EventsError("forbidden", message)` from `onSubscribe` to refuse a subscribe or poll with `-32024`.
- 626382e: MCP Events (experimental): a refused anonymous webhook subscription now explains that webhooks need an authenticated client and links to the docs (`data.docs`). With `MCP_USE_EVENTS_INSECURE=1`, `events/list` reports `_meta["com.mcp-use/events"].insecure`; the new `getEventsCatalog()` returns it, and the Inspector shows a banner that anonymous webhook subscriptions are allowed. The Inspector now loads the events catalog on connect and on `notifications/events/list_changed`, so the Events tab opens with it.

### Patch Changes

- 626382e: Ship the Inspector server-list fix from #3208. `client@2.5.0-canary.0` and `inspector@20.4.0-canary.0` were published before that fix merged: the Inspector keeps you on a server after you save its connection settings, reconnecting no longer moves it to the end of the list, auto-connected servers no longer get "Auto-connected Server" as their alias, and aliases survive OAuth redirects and tunnel recovery.
- 626382e: Keep servers in place in the Inspector's server list. `McpClientProvider` no longer drops a server from `servers` while `updateServer` or `reconnectServer` remounts it, so the Inspector stays on the server after you save connection settings instead of falling back to the dashboard, and reconnecting no longer moves the server to the end of the list. Auto-connected servers no longer get "Auto-connected Server" as their alias (existing saved placeholders are cleared), OAuth redirects and tunnel recovery keep the user's alias, and server avatars keep their colors when the list changes.

## 2.5.0-canary.1

### Patch Changes

- 0330529: Ship the Inspector server-list fix from #3208. `client@2.5.0-canary.0` and `inspector@20.4.0-canary.0` were published before that fix merged: the Inspector keeps you on a server after you save its connection settings, reconnecting no longer moves it to the end of the list, auto-connected servers no longer get "Auto-connected Server" as their alias, and aliases survive OAuth redirects and tunnel recovery.

## 2.5.0-canary.0

### Minor Changes

- 9e4210b: MCP Events: `server.event()` with `emit(data, { eventId })`, served in two dialects chosen per request: ChatGPT's (webhook) and the official `io.modelcontextprotocol/events` extension (webhook and `events/poll`, `notifications/events/list_changed`, `Mcp-Name`/`Mcp-Param-*` validation, SEP error codes). Callback verification, Standard Webhooks signing with retries, memory, file (`mcp-use dev`) and Upstash REST storage (`mcp-use/events`), client poll, subscribe and webhook receiver helpers (`@mcp-use/client/events`) and `useMcpEvent` (`@mcp-use/client/react`), the Inspector Events tab, and `mcp-use client <server> events` and `mcp-use events subscriptions` CLI commands.
- fd5900f: MCP Events are experimental and may change in a minor release. Event filters now see the subscriber: `match(ctx, event, args)` (replacing `matches(args, data)`) for webhook delivery and `events/poll`; a new `onSubscribe(ctx, args)` hook receives `ctx.principal` and `ctx.userId` for webhook subscriptions and `events/poll`. Throw `new EventsError("forbidden", message)` from `onSubscribe` to refuse a subscribe or poll with `-32024`.
- fd5900f: MCP Events (experimental): a refused anonymous webhook subscription now explains that webhooks need an authenticated client and links to the docs (`data.docs`). With `MCP_USE_EVENTS_INSECURE=1`, `events/list` reports `_meta["com.mcp-use/events"].insecure`; the new `getEventsCatalog()` returns it, and the Inspector shows a banner that anonymous webhook subscriptions are allowed. The Inspector now loads the events catalog on connect and on `notifications/events/list_changed`, so the Events tab opens with it.

### Patch Changes

- 4f806d7: Keep servers in place in the Inspector's server list. `McpClientProvider` no longer drops a server from `servers` while `updateServer` or `reconnectServer` remounts it, so the Inspector stays on the server after you save connection settings instead of falling back to the dashboard, and reconnecting no longer moves the server to the end of the list. Auto-connected servers no longer get "Auto-connected Server" as their alias (existing saved placeholders are cleared), OAuth redirects and tunnel recovery keep the user's alias, and server avatars keep their colors when the list changes.

## 2.4.6

### Patch Changes

- 4b2e49e: Route OAuth discovery, registration, and token requests through `oauthProxyUrl` for `BrowserMCPClient`. `HttpConnector` now wraps the configured fetch with the OAuth provider's scoped fetch, so every client applies the proxy the same way and MCP transport requests stay on the configured fetch.
- 4b2e49e: Stop telemetry from reading `globalThis.localStorage` outside the browser. The opt-out and source-hint checks fell back to `localStorage` in every runtime. On Node 25, reading a property of that global prints `Warning: --localstorage-file was provided without a valid path` unless Node runs with `--localstorage-file`, so creating an `MCPClient` printed it. The client’s Node runtime now uses the `MCP_USE_ANONYMIZED_TELEMETRY` and `MCP_USE_TELEMETRY_SOURCE` env vars; browsers keep using `localStorage`.
- 4b2e49e: Code mode's VM executor no longer loses error details or fails the run when the executed code logs something. `console.error(e)` and `console.error({ error: e })` on a caught error used to log `{}` for the error and now log `Error: Boom`. An error's `cause` is logged too, for example `TypeError: fetch failed (cause: Error: connect ECONNREFUSED)`. Logging an object with a circular reference or a BigInt used to throw into the executed code and fail it; those values now appear as `"[Circular]"` and `"1n"`. A value whose getters, `toJSON` or `toString` throw no longer fails the run either: it is logged with `String(value)`, or as `[unserializable value]` when that throws too. Other objects are logged as the same pretty-printed JSON as before.
- 4b2e49e: fix(client): allow bracketed IPv6 hostnames and prevent path double percent-encoding in sanitizeUrl
  - Support RFC 3986 and WHATWG bracketed IPv6 hostnames (e.g., `[::1]`) in `sanitizeUrl` instead of falsely rejecting them as malformed.
  - Preserve already percent-encoded path octets (`%XX`) in `url.pathname` and `url.hash` to prevent double percent-encoding (such as `%20` -> `%2520`).
  - Preserve forward slashes in fragment identifiers for SPA routes (e.g. `#/routes/profile`).

- 4b2e49e: Start a stdio server whose config has a `command` and no `args`. `MCPClient` used to reject that config with "Cannot determine connector type from config" even though `StdioConnector` already defaults `args` to an empty list.
- 4b2e49e: `getViewResourceUri()` and `isViewTool()` now also read the deprecated flat `_meta["ui/resourceUri"]` key, so tools from servers that only send that key are detected as MCP Apps views.

## 2.4.6-canary.4

### Patch Changes

- 620471f: `getViewResourceUri()` and `isViewTool()` now also read the deprecated flat `_meta["ui/resourceUri"]` key, so tools from servers that only send that key are detected as MCP Apps views.

## 2.4.6-canary.3

### Patch Changes

- 130bd44: Start a stdio server whose config has a `command` and no `args`. `MCPClient` used to reject that config with "Cannot determine connector type from config" even though `StdioConnector` already defaults `args` to an empty list.

## 2.4.6-canary.2

### Patch Changes

- c4c27e0: Stop telemetry from reading `globalThis.localStorage` outside the browser. The opt-out and source-hint checks fell back to `localStorage` in every runtime. On Node 25, reading a property of that global prints `Warning: --localstorage-file was provided without a valid path` unless Node runs with `--localstorage-file`, so creating an `MCPClient` printed it. The client’s Node runtime now uses the `MCP_USE_ANONYMIZED_TELEMETRY` and `MCP_USE_TELEMETRY_SOURCE` env vars; browsers keep using `localStorage`.

## 2.4.6-canary.1

### Patch Changes

- 8adac01: Route OAuth discovery, registration, and token requests through `oauthProxyUrl` for `BrowserMCPClient`. `HttpConnector` now wraps the configured fetch with the OAuth provider's scoped fetch, so every client applies the proxy the same way and MCP transport requests stay on the configured fetch.
- db11d54: Code mode's VM executor no longer loses error details or fails the run when the executed code logs something. `console.error(e)` and `console.error({ error: e })` on a caught error used to log `{}` for the error and now log `Error: Boom`. An error's `cause` is logged too, for example `TypeError: fetch failed (cause: Error: connect ECONNREFUSED)`. Logging an object with a circular reference or a BigInt used to throw into the executed code and fail it; those values now appear as `"[Circular]"` and `"1n"`. A value whose getters, `toJSON` or `toString` throw no longer fails the run either: it is logged with `String(value)`, or as `[unserializable value]` when that throws too. Other objects are logged as the same pretty-printed JSON as before.

## 2.4.6-canary.0

### Patch Changes

- 00aa1a9: fix(client): allow bracketed IPv6 hostnames and prevent path double percent-encoding in sanitizeUrl
  - Support RFC 3986 and WHATWG bracketed IPv6 hostnames (e.g., `[::1]`) in `sanitizeUrl` instead of falsely rejecting them as malformed.
  - Preserve already percent-encoded path octets (`%XX`) in `url.pathname` and `url.hash` to prevent double percent-encoding (such as `%20` -> `%2520`).
  - Preserve forward slashes in fragment identifiers for SPA routes (e.g. `#/routes/profile`).

## 2.4.5

### Patch Changes

- e4ff892: Close Node OAuth loopback connections after callbacks, cancellation, and timeout without truncating the callback response.
- e4ff892: Fix `useMcp().authTokens.expires_at` moving later on every reconnect for opaque (non-JWT) tokens. The expiry was recomputed as now plus `expires_in` each time stored tokens were read, so a token that was 50 minutes into a 1-hour lifetime was reported as valid for another hour. The absolute expiry is now saved alongside the tokens when they are received and reused on later reads. JWT tokens still use their `exp` claim.

## 2.4.5-canary.1

### Patch Changes

- d1999a0: Fix `useMcp().authTokens.expires_at` moving later on every reconnect for opaque (non-JWT) tokens. The expiry was recomputed as now plus `expires_in` each time stored tokens were read, so a token that was 50 minutes into a 1-hour lifetime was reported as valid for another hour. The absolute expiry is now saved alongside the tokens when they are received and reused on later reads. JWT tokens still use their `exp` claim.

## 2.4.5-canary.0

### Patch Changes

- e6e0e39: Close Node OAuth loopback connections after callbacks, cancellation, and timeout without truncating the callback response.

## 2.4.4

### Patch Changes

- 96b6aa5: Send `Mcp-Param-*` headers for tool parameters annotated with `x-mcp-header` when calling tools from a browser. The SDK only mirrors these parameters outside browsers, so browser clients such as the Inspector sent the value in the request body only and servers requiring the header rejected the call.
- 96b6aa5: Validate discovered OAuth metadata with the official SDK before classifying an anonymous MCP connection as mixed auth. Root metadata for a different resource no longer causes public endpoints to appear to require authentication.

  Reject cached OAuth credentials with a missing, empty, or mismatched issuer stamp rather than adopting them for a newly discovered issuer.

## 2.4.4-canary.1

### Patch Changes

- 9ab2723: Validate discovered OAuth metadata with the official SDK before classifying an anonymous MCP connection as mixed auth. Root metadata for a different resource no longer causes public endpoints to appear to require authentication.

  Reject cached OAuth credentials with a missing, empty, or mismatched issuer stamp rather than adopting them for a newly discovered issuer.

## 2.4.4-canary.0

### Patch Changes

- b2f55fc: Send `Mcp-Param-*` headers for tool parameters annotated with `x-mcp-header` when calling tools from a browser. The SDK only mirrors these parameters outside browsers, so browser clients such as the Inspector sent the value in the request body only and servers requiring the header rejected the call.

## 2.4.3

### Patch Changes

- aa78231: Correct API reference comments. In `@mcp-use/client`, stdio `env` does not inherit the parent process environment, `defaultRequestOptions` applies only to the initial tool listing, `VMExecutorOptions.memoryLimitMb` is not enforced, and several examples referenced fields and connectors that do not exist. In `mcp-use`, legacy stateless GET, DELETE, and HEAD requests are documented as returning `204`, the `withMcpUse` defaults match the build, and the `mcp-use/vite`, `mcp-use/tanstack-start`, and `mcp-use/tanstack-start/vite` entry points now appear in the generated API reference.

## 2.4.3-canary.0

### Patch Changes

- c64b4d4: Correct API reference comments. In `@mcp-use/client`, stdio `env` does not inherit the parent process environment, `defaultRequestOptions` applies only to the initial tool listing, `VMExecutorOptions.memoryLimitMb` is not enforced, and several examples referenced fields and connectors that do not exist. In `mcp-use`, legacy stateless GET, DELETE, and HEAD requests are documented as returning `204`, the `withMcpUse` defaults match the build, and the `mcp-use/vite`, `mcp-use/tanstack-start`, and `mcp-use/tanstack-start/vite` entry points now appear in the generated API reference.

## 2.4.2

### Patch Changes

- 6bf3a79: Implement `listTools` and protocol metadata on `CodeModeConnector`

## 2.4.2-canary.0

### Patch Changes

- b3990f0: Implement `listTools` and protocol metadata on `CodeModeConnector`

## 2.4.1

### Patch Changes

- 24bf7b0: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

## 2.4.1-canary.0

### Patch Changes

- df6440c: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

## 2.4.0

### Minor Changes

- cdf2cc6: Expose optional reactive OAuth UserInfo on `useMcp` and `useMcpServer`, plus an explicit `getUserInfo()` method. Allow the Inspector OAuth proxy to fetch only metadata-bound UserInfo endpoints with GET.

### Patch Changes

- cdf2cc6: Decode base64 MCP App HTML resources as UTF-8 so non-ASCII text renders correctly in React views.
- cdf2cc6: Document that `proxyOAuthRequests` also routes UserInfo requests through the OAuth proxy.

## 2.4.0-canary.2

### Patch Changes

- 63b923e: Document that `proxyOAuthRequests` also routes UserInfo requests through the OAuth proxy.

## 2.4.0-canary.1

### Minor Changes

- 604b130: Expose optional reactive OAuth UserInfo on `useMcp` and `useMcpServer`, plus an explicit `getUserInfo()` method. Allow the Inspector OAuth proxy to fetch only metadata-bound UserInfo endpoints with GET.

## 2.3.5-canary.0

### Patch Changes

- 19a3d94: Decode base64 MCP App HTML resources as UTF-8 so non-ASCII text renders correctly in React views.

## 2.3.4

### Patch Changes

- 7d71ef7: `BrowserMCPClient` now expands the `capabilities.views` shorthand into the `io.modelcontextprotocol/ui` extension and forwards `roots` and `defaultRequestOptions` to the connector, matching the Node client.
- 7d71ef7: `getOAuthTokenExpiry` now reads the JWT `exp` claim when the token payload contains the Base64URL characters `-` or `_`. These tokens previously fell back to `expires_in`, so nothing changes for providers that return `expires_in`. The `authTokens.expires_at` docs now say milliseconds, matching the value `useMcp` has always returned.
- 7d71ef7: Views no longer stay pending forever when the host cancels the tool call that rendered them. When `ui/notifications/tool-cancelled` arrives before a result, `useToolContext()` now switches to `status: "error"` with a new `ToolCancelledError` (exported from `mcp-use/react`) that carries the host's `reason`. Views that already render `error.message` show the cancellation without changes. Check `error instanceof ToolCancelledError` to show a "Cancelled" state or a retry. A cancellation that arrives after a result is still ignored.

  `ToolContextError` is now `ToolError | ToolCancelledError`. Narrow with `instanceof ToolError` before reading `error.result`.

  `ViewRenderer` no longer sends `tool-cancelled` when a tool call made by the view fails. That failure already rejects the view's call, and the notification refers to the tool call that rendered the view.

## 2.3.4-canary.2

### Patch Changes

- 1a5dbe5: `getOAuthTokenExpiry` now reads the JWT `exp` claim when the token payload contains the Base64URL characters `-` or `_`. These tokens previously fell back to `expires_in`, so nothing changes for providers that return `expires_in`. The `authTokens.expires_at` docs now say milliseconds, matching the value `useMcp` has always returned.

## 2.3.4-canary.1

### Patch Changes

- a294830: `BrowserMCPClient` now expands the `capabilities.views` shorthand into the `io.modelcontextprotocol/ui` extension and forwards `roots` and `defaultRequestOptions` to the connector, matching the Node client.

## 2.3.4-canary.0

### Patch Changes

- a7f5b34: Views no longer stay pending forever when the host cancels the tool call that rendered them. When `ui/notifications/tool-cancelled` arrives before a result, `useToolContext()` now switches to `status: "error"` with a new `ToolCancelledError` (exported from `mcp-use/react`) that carries the host's `reason`. Views that already render `error.message` show the cancellation without changes. Check `error instanceof ToolCancelledError` to show a "Cancelled" state or a retry. A cancellation that arrives after a result is still ignored.

  `ToolContextError` is now `ToolError | ToolCancelledError`. Narrow with `instanceof ToolError` before reading `error.result`.

  `ViewRenderer` no longer sends `tool-cancelled` when a tool call made by the view fails. That failure already rejects the view's call, and the notification refers to the tool call that rendered the view.

## 2.3.3

### Patch Changes

- 4866186: Prevent sibling inline MCP View widgets from clobbering global document fullscreen and pip attributes.
- 4866186: Keep MCP App iframe backgrounds transparent when embedded in dark hosts by matching the iframe color scheme to the sandbox document.
- 4866186: Forward `modelContent` from the `window.openai.setWidgetState` compatibility shim to the host as `ui/update-model-context`, so view model context reaches the Inspector Chat LLM. `privateContent` and `imageIds` stay in the view, and the setter still resolves on surfaces without model context.

## 2.3.3-canary.1

### Patch Changes

- 6e6f391: Keep MCP App iframe backgrounds transparent when embedded in dark hosts by matching the iframe color scheme to the sandbox document.

## 2.3.3-canary.0

### Patch Changes

- b906d63: Prevent sibling inline MCP View widgets from clobbering global document fullscreen and pip attributes.

## 2.3.2

### Patch Changes

- b1bda25: Restore SDK progress and cancellation notification handling by forwarding the SDK handler arguments. Remove obsolete SDK v2 beta progress workarounds, including the extra HTTP SSE reader, and preserve progress routing across concurrent calls and multi-round retries.

## 2.3.2-canary.0

### Patch Changes

- 6f818f8: Restore SDK progress and cancellation notification handling by forwarding the SDK handler arguments. Remove obsolete SDK v2 beta progress workarounds, including the extra HTTP SSE reader, and preserve progress routing across concurrent calls and multi-round retries.

## 2.3.1

### Patch Changes

- 485c79c: Stabilize `clientInfo` and `proxyConfig` dependencies in `useMcp` to prevent reconnection loops on parent component re-renders.
- 485c79c: Clean up sandbox proxy message listener and cancel pending readiness wait on `ViewRenderer` unmount.
- 485c79c: Prevent duplicate subprocesses and HTTP transports from concurrent connection attempts. Coordinate connection and disconnection calls so a later disconnect cancels in-flight and queued reconnects, releasing resources before shutdown completes.
- 485c79c: Replace the temporary `@mcp-use/ext-apps` package alias with the official `@modelcontextprotocol/ext-apps` 2.0.0 release. The upstream release includes the SDK v2 role-isolation work previously carried by the fork.

## 2.3.1-canary.3

### Patch Changes

- 4740f9b: Replace the temporary `@mcp-use/ext-apps` package alias with the official `@modelcontextprotocol/ext-apps` 2.0.0 release. The upstream release includes the SDK v2 role-isolation work previously carried by the fork.

## 2.3.1-canary.2

### Patch Changes

- 6e6de8b: Prevent duplicate subprocesses and HTTP transports from concurrent connection attempts. Coordinate connection and disconnection calls so a later disconnect cancels in-flight and queued reconnects, releasing resources before shutdown completes.

## 2.3.1-canary.1

### Patch Changes

- ce6b9e1: Stabilize `clientInfo` and `proxyConfig` dependencies in `useMcp` to prevent reconnection loops on parent component re-renders.

## 2.3.1-canary.0

### Patch Changes

- 322a6d3: Clean up sandbox proxy message listener and cancel pending readiness wait on `ViewRenderer` unmount.

## 2.3.0

### Minor Changes

- 73aecd4: Add a dependency-free Vercel AI SDK adapter that exposes MCP tools as dynamic tools. The adapter is structurally compatible with AI SDK v5 through v7, preserves MCP metadata and raw tool results, and does not add an AI SDK dependency to `@mcp-use/client`.

## 2.3.0-canary.0

### Minor Changes

- eacd9a9: Add a dependency-free Vercel AI SDK adapter that exposes MCP tools as dynamic tools. The adapter is structurally compatible with AI SDK v5 through v7, preserves MCP metadata and raw tool results, and does not add an AI SDK dependency to `@mcp-use/client`.

## 2.2.5

### Patch Changes

- 8c619f2: Prevent concurrent package publishing from removing the Client build while its tarball is being created, and verify every published artifact contains its declared files and entry points.

## 2.2.5-canary.0

### Patch Changes

- 8c619f2: Prevent concurrent package publishing from removing the Client build while its tarball is being created, and verify every published artifact contains its declared files and entry points.

## 2.2.4

### Patch Changes

- 5e7e350: Rebind the OAuth loopback listener after a failed bind. `startLoopback()` assigned `this.server` before `listen()` resolved, so a bind failure left a server that was never listening; the `if (this.server) return` guard then made every later authorization skip binding and hang until the auth timeout.

## 2.2.4-canary.0

### Patch Changes

- b951f1f: Rebind the OAuth loopback listener after a failed bind. `startLoopback()` assigned `this.server` before `listen()` resolved, so a bind failure left a server that was never listening; the `if (this.server) return` guard then made every later authorization skip binding and hang until the auth timeout.

## 2.2.3

### Patch Changes

- 32da345: Stop OAuth authorization retries after the client disconnects.
- 32da345: Fix `listAllResources` throwing a raw `TypeError` when a disconnect lands between pages. The pagination loop read `this.client` once per page, so `disconnect()` clearing it mid-listing surfaced `Cannot read properties of null (reading 'listResources')` instead of the transport's own error.

## 2.2.3-canary.1

### Patch Changes

- 676902b: Fix `listAllResources` throwing a raw `TypeError` when a disconnect lands between pages. The pagination loop read `this.client` once per page, so `disconnect()` clearing it mid-listing surfaced `Cannot read properties of null (reading 'listResources')` instead of the transport's own error.

## 2.2.3-canary.0

### Patch Changes

- 0eca6f2: Stop OAuth authorization retries after the client disconnects.

## 2.2.2

### Patch Changes

- 82772dc: Ensure `useMcp` exposes OAuth tokens in the same render that marks an authenticated connection as ready.

## 2.2.2-canary.0

### Patch Changes

- fed8d64: Ensure `useMcp` exposes OAuth tokens in the same render that marks an authenticated connection as ready.

## 2.2.1

### Patch Changes

- f2f4fdb: Disconnect the session that `MCPClient.createSession()` replaces. Recreating a session for a server that already had one overwrote the session slot without disconnecting the old connector, so its stdio child process (or HTTP session) stayed alive and was no longer reachable from `closeSession()`/`closeAllSessions()`.

## 2.2.1-canary.0

### Patch Changes

- 45dd7f2: Disconnect the session that `MCPClient.createSession()` replaces. Recreating a session for a server that already had one overwrote the session slot without disconnecting the old connector, so its stdio child process (or HTTP session) stayed alive and was no longer reachable from `closeSession()`/`closeAllSessions()`.

## 2.2.0

### Minor Changes

- 1af9beb: Support passing MCP `RequestOptions` through prompt reads.

## 2.2.0-canary.0

### Minor Changes

- 3461646: Support passing MCP `RequestOptions` through prompt reads.

## 2.1.5

### Patch Changes

- bdd8ec8: fix the OpenAI compatibility shim to return a promise from `setWidgetState`, preserving the v1 `useWidget()` contract while keeping native v2 MCP Apps behavior unchanged.

## 2.1.5-canary.0

### Patch Changes

- bdd8ec8: fix the OpenAI compatibility shim to return a promise from `setWidgetState`, preserving the v1 `useWidget()` contract while keeping native v2 MCP Apps behavior unchanged.

## 2.1.4

### Patch Changes

- 6343150: Refresh persisted browser OAuth discovery whenever an MCP server sends a new protected-resource metadata challenge, including when the metadata URL is unchanged.
- c9c944b: Recover browser OAuth discovery when a fresh MCP `resource_metadata` challenge conflicts with incomplete or stale persisted discovery state.

## 2.1.4-canary.1

### Patch Changes

- 6343150: Refresh persisted browser OAuth discovery whenever an MCP server sends a new protected-resource metadata challenge, including when the metadata URL is unchanged.

## 2.1.4-canary.0

### Patch Changes

- c9c944b: Recover browser OAuth discovery when a fresh MCP `resource_metadata` challenge conflicts with incomplete or stale persisted discovery state.

## 2.1.3

### Patch Changes

- aba4346: Stop blocking legacy HTTP connection readiness for up to five seconds while the optional standalone SSE stream attaches. Notification and reverse-RPC handlers are now registered before the handshake so request/response operations can proceed immediately without racing inbound messages.
- aba4346: Defer Node OAuth store creation and callback port persistence until an authorization flow actually begins.

## 2.1.3-canary.1

### Patch Changes

- 0e65b00: Stop blocking legacy HTTP connection readiness for up to five seconds while the optional standalone SSE stream attaches. Notification and reverse-RPC handlers are now registered before the handshake so request/response operations can proceed immediately without racing inbound messages.

## 2.1.3-canary.0

### Patch Changes

- 77ceb91: Defer Node OAuth store creation and callback port persistence until an authorization flow actually begins.

## 2.1.2

### Patch Changes

- 4104309: Replay MCP App invocation state when a Vite or React development runtime initializes a replacement guest App inside the existing iframe.

## 2.1.2-canary.0

### Patch Changes

- f18ba62: Replay MCP App invocation state when a Vite or React development runtime initializes a replacement guest App inside the existing iframe.

## 2.1.1

### Patch Changes

- e17cd7b: Enable the Inspector Skills tab when a dev-server HMR reload adds skills after
  the initial connection negotiated without the Skills extension.
- e17cd7b: Detect mixed-auth MCP servers without blocking anonymous connections, expose optional authentication in React, the CLI, and the Inspector, resume protected operations through the official SDK OAuth flow, and preserve multiple Set-Cookie headers through the Node bridge for colocated OAuth servers.
- e17cd7b: Surface mixed-auth state when protected resource, prompt, skill, completion, or refresh operations require OAuth, so React clients retain their ready anonymous connection and can present authentication for every challenged operation.
- e17cd7b: Disable reverse-proxy buffering for open-ended MCP SSE responses so v2 subscription acknowledgements reach clients immediately, and move optional mixed-auth discovery off the connection readiness path while preserving asynchronous React updates and CLI reporting.
- e17cd7b: Recover mixed-auth metadata discovery after transient failures, preserve ready React connections when optional token projection fails, report authenticated state after challenged OAuth, correct CLI login recovery, suppress failure results for user-cancelled Inspector tools, and keep the mixed-OAuth example's authorization guard aligned with MCP JSON parsing.
- e17cd7b: Fix code mode with a custom executor function: the first `executeCode()` call no longer throws `Custom executor function should be handled in executeCode`, `searchTools()` works instead of always throwing, and `close()` runs executor cleanup. Also forward `detail_level` from the `search_tools` meta tool instead of silently coercing every value to `"full"`.

## 2.1.1-canary.4

### Patch Changes

- b4caaa3: Surface mixed-auth state when protected resource, prompt, skill, completion, or refresh operations require OAuth, so React clients retain their ready anonymous connection and can present authentication for every challenged operation.

## 2.1.1-canary.3

### Patch Changes

- e7ca969: Enable the Inspector Skills tab when a dev-server HMR reload adds skills after
  the initial connection negotiated without the Skills extension.

## 2.1.1-canary.2

### Patch Changes

- 6c310bf: Fix code mode with a custom executor function: the first `executeCode()` call no longer throws `Custom executor function should be handled in executeCode`, `searchTools()` works instead of always throwing, and `close()` runs executor cleanup. Also forward `detail_level` from the `search_tools` meta tool instead of silently coercing every value to `"full"`.

## 2.1.1-canary.1

### Patch Changes

- c5262c9: Disable reverse-proxy buffering for open-ended MCP SSE responses so v2 subscription acknowledgements reach clients immediately, and move optional mixed-auth discovery off the connection readiness path while preserving asynchronous React updates and CLI reporting.

## 2.1.1-canary.0

### Patch Changes

- 1c3e40b: Detect mixed-auth MCP servers without blocking anonymous connections, expose optional authentication in React, the CLI, and the Inspector, resume protected operations through the official SDK OAuth flow, and preserve multiple Set-Cookie headers through the Node bridge for colocated OAuth servers.

## 2.1.0

### Minor Changes

- 2daf9c9: Add typed Skills over MCP client operations, a capability-gated Inspector
  file explorer with integrity verification, and removable progressive skill
  context in Inspector chat.

### Patch Changes

- 60eb3ac: Populate the Inspector's `window.openai` compatibility bridge with tool lifecycle globals and host actions while preserving the native MCP Apps handshake for V2 views.
- 792e8eb: Allow widget-declared MCP App sandbox CSPs to use dynamic compilation while preserving their declared domain restrictions.
- 52f535c: Allow modern MCP connections to remain ready when the server omits optional identity metadata. Direct proxy connections now report a clear error when an anonymous upstream cannot provide a namespace.
- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

## 2.1.0-canary.5

### Minor Changes

- 2daf9c9: Add typed Skills over MCP client operations, a capability-gated Inspector
  file explorer with integrity verification, and removable progressive skill
  context in Inspector chat.

### Patch Changes

- 60eb3ac: Populate the Inspector's `window.openai` compatibility bridge with tool lifecycle globals and host actions while preserving the native MCP Apps handshake for V2 views.
- 792e8eb: Allow widget-declared MCP App sandbox CSPs to use dynamic compilation while preserving their declared domain restrictions.
- 819ef5b: Prevent iframe console log records from being parsed as MCP Apps JSON-RPC messages in the Inspector.
- 52f535c: Allow modern MCP connections to remain ready when the server omits optional identity metadata. Direct proxy connections now report a clear error when an anonymous upstream cannot provide a namespace.
- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

## 2.1.0-canary.4

### Patch Changes

- 792e8eb: Allow widget-declared MCP App sandbox CSPs to use dynamic compilation while preserving their declared domain restrictions.

## 2.1.0-canary.3

### Minor Changes

- 2daf9c9: Add typed Skills over MCP client operations, a capability-gated Inspector
  file explorer with integrity verification, and removable progressive skill
  context in Inspector chat.

### Patch Changes

- 819ef5b: Prevent iframe console log records from being parsed as MCP Apps JSON-RPC messages in the Inspector.

## 2.0.2-canary.2

### Patch Changes

- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

## 2.0.2-canary.1

### Patch Changes

- 60eb3ac: Populate the Inspector's `window.openai` compatibility bridge with tool lifecycle globals and host actions while preserving the native MCP Apps handshake for V2 views.

## 2.0.2-canary.0

### Patch Changes

- 52f535c: Allow modern MCP connections to remain ready when the server omits optional identity metadata. Direct proxy connections now report a clear error when an anonymous upstream cannot provide a namespace.

## 2.0.1

### Patch Changes

- 33e30cb: Make the stdio `errlog` option work, and expose `stderr` as a supported mode.

  The transport was spawned without `stderr: "pipe"`, so the SDK defaulted to `"inherit"`, `transport.stderr` was null, and the block that forwards the child's stderr to `errlog` never ran. `errlog` now receives the child's stderr by default:

  ```ts
  new StdioConnector({ command, args, errlog });
  ```

  `stderr` is accepted on `StdioConnector` and `StdioServerConfig` and forwarded to the transport, so the previous behaviour is still available explicitly:

  ```ts
  new StdioConnector({ command, args, stderr: "inherit" });
  ```

  **Behaviour change:** stdio children previously inherited the parent's stderr file descriptor and now get a pipe by default. Output still reaches `process.stderr` when no `errlog` is given, but a child that checks whether stderr is a TTY will no longer see one, which can disable its colorized output. Pass `stderr: "inherit"` to restore that, or `"ignore"` to discard child stderr entirely.

  Forwarding also pipes with `{ end: false }` and unpipes on close, so a caller-owned `errlog` is not closed when a child exits and can be reused across reconnects or several connectors.

- 33e30cb: Stop leaking the full parent process environment to stdio MCP servers when explicit environment variables are configured.

## 2.0.1-canary.1

### Patch Changes

- f5a765f: Make the stdio `errlog` option work, and expose `stderr` as a supported mode.

  The transport was spawned without `stderr: "pipe"`, so the SDK defaulted to `"inherit"`, `transport.stderr` was null, and the block that forwards the child's stderr to `errlog` never ran. `errlog` now receives the child's stderr by default:

  ```ts
  new StdioConnector({ command, args, errlog });
  ```

  `stderr` is accepted on `StdioConnector` and `StdioServerConfig` and forwarded to the transport, so the previous behaviour is still available explicitly:

  ```ts
  new StdioConnector({ command, args, stderr: "inherit" });
  ```

  **Behaviour change:** stdio children previously inherited the parent's stderr file descriptor and now get a pipe by default. Output still reaches `process.stderr` when no `errlog` is given, but a child that checks whether stderr is a TTY will no longer see one, which can disable its colorized output. Pass `stderr: "inherit"` to restore that, or `"ignore"` to discard child stderr entirely.

  Forwarding also pipes with `{ end: false }` and unpipes on close, so a caller-owned `errlog` is not closed when a child exits and can be reused across reconnects or several connectors.

## 2.0.1-canary.0

### Patch Changes

- 4ea75fd: Stop leaking the full parent process environment to stdio MCP servers when explicit environment variables are configured.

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

- f259641: Align view authoring layout, typing shims, and local dev host behavior across the v2 stack.

  **mcp-use**
  - Move file-based view sources from `resources/` to `views/` (wire exposure stays MCP resources).
  - Replace root `tools.d.ts` with `mcp-env.d.ts`, adding CSS module typing plus the live `Register` import shim; dev/build create it exclusively when absent.
  - Simplify favicon selection to the first icon (or explicit `favicon` config).
  - Auto-respawn the dev tunnel on disconnect with exponential backoff and subdomain fallback.

  **@mcp-use/client**
  - Add `mockOpenAiFileApis` on `ViewRenderer` and export `injectOpenAiFileApis` so `useFiles()` works in inspector and other local hosts.
  - Advertise host `message` capability by default.

  **@mcp-use/inspector**
  - Enable `mockOpenAiFileApis` in view preview and standalone host props.

  **create-mcp-use-app**
  - Refresh starter, blank, and MCP Apps scaffolds for `views/`, `mcp-env.d.ts`, webp demo assets, and the expanded product-search carousel template.

### Patch Changes

- c878835: Fix duplicated public assets in production builds and remove Scarf telemetry.

  **mcp-use**
  - Set `publicDir: false` on all Vite build steps so project `public/` is copied only to `.mcp-use/build/views/public/` (not duplicated at the build root or inside each view outDir).
  - Raise the view client build `chunkSizeWarningLimit` to reduce noisy warnings for large view bundles.

  **@mcp-use/client**
  - Remove Scarf download telemetry (`captureScarf`, beacon helpers, and related storage); PostHog remains the sole telemetry provider.

  **@mcp-use/inspector**
  - Drop inspector package-download Scarf tracking on init; update README and e2e docs to reflect PostHog-only telemetry.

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

- 24d2024: Make MCP Apps Chat messages await delivery, scope widget model context to the active Chat surface, and keep app-only tools out of model tool registries.
- ac3d1eb: Harden browser launching, Inspector routes, and browser persistence. OAuth
  session values are encrypted at rest, secret connection fields are no longer
  persisted, Inspector assets and proxy/OAuth APIs are rate-limited, and CLI
  browser opening now validates HTTP(S) targets and uses shell-free launchers.
- 0d9dd27: Default `jsonSchemaValidator` (`DialectJsonSchemaValidator`) now accepts JSON Schema draft-04/-07/2019-09 dialects emitted by v1-era servers, fixing `InvalidParams` on `callTool` for tools with `outputSchema` (issue #1839).
- bef150a: Expose the OAuth protected-resource URL with React auth tokens for consumers that perform server-side token refresh.
- f3fc8da: Surface manual browser OAuth failures immediately instead of treating them as popup handoffs.
- eedeb4f: Restore complete Inspector relay support for MCP transport and OAuth discovery, registration, and token exchange. Keep confidential dynamic-client secrets in the server-side BFF, recover stale per-server browser OAuth and connection storage safely, isolate callback exchange from background reconnects, and tolerate unsupported optional inventory methods.

  Improve Inspector diagnostics and connection-list behavior with inline error details, a localhost recovery command for hosted callback rejections, newest-first servers, bottom scroll spacing, reliable favicon loading, and versioned revalidated standalone assets.

  Make the Inspector project-pinned local development tooling. Generated projects install `@mcp-use/inspector` as a dev dependency, and `mcp-use dev` dynamically calls its framework-neutral `mountInspector()` on the existing listener. The installed package now owns the only MCP/OAuth proxy and serves its `dist/app` browser bundle locally with no remote application fallback; production handlers no longer expose an Inspector shell or duplicate proxy implementation.

- a3d8591: Make Inspector connection modes authoritative for MCP proxy routing. Auto mode now attempts a direct browser connection before falling back to the configured CORS proxy, Direct mode never uses or falls back to the proxy, and Proxy mode uses it immediately. Clear stale proxy settings when an existing Inspector connection changes modes, keep the server's built-in Inspector on direct origin-level OAuth metadata discovery when no proxy backend is mounted, bypass the browser HTTP cache for OAuth metadata so Origin-specific CORS responses cannot be reused across Inspector origins, make the server-tile Authenticate action clear stored OAuth discovery before starting a fresh flow, and discard authorization-server-generated client secrets from public browser DCR results instead of persisting them.
- c7accd6: Fix standalone Inspector OAuth and CDN delivery.

  **@mcp-use/inspector**
  - Serve the built UI from `dist/cdn/` locally in standalone mode (`pnpm start` / `npx`); embedded mounts still default to jsDelivr `@beta`.
  - Point `pnpm start` at `dist/cli.js` so standalone runs the full proxy + OAuth BFF shell.
  - Skip `dev/info` tunnel probes in standalone mode (route exists only under `mcp-use dev`).
  - Simplify e2e matrix: builtin/prod modes rely on in-process static assets instead of a separate CDN fixture server.
  - Document jsDelivr-first embedding vs local standalone in `docs/inspector/integration.mdx`.

  **@mcp-use/client**
  - Fix Linear (and other OAuth) redirect flows: do not auto-connect saved MCP servers on `/oauth/callback`, which overwrote the PKCE verifier before token exchange.
  - Stop HEAD health-check polling after a 405/404 from servers that only accept POST (reduces console noise for providers like Linear).

- 7826695: Ship a Next.js drop-in adapter and harden sandbox view loading in the React client.

  **mcp-use**
  - Add `mcp-use/next` with `withMcpUse` and `createNextHandler` so MCP servers can mount inside Next.js App Router projects.
  - Teach `mcp-use dev` / `mcp-use build` to discover `--mcp-dir` / `--views-dir`, load Next-style `.env*` files, and shim Next server-only modules when building standalone from a Next host.
  - Add Next.js drop-in and standalone examples plus CI verification for the example suite.

  **@mcp-use/client**
  - Load blob sandboxes via `iframe.srcdoc` and delay blob URL revocation so React StrictMode remounts do not break view rendering.

- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- 95d286e: Replace the transitive `pkg.pr.new` MCP v2 preview dependencies with registry-published SDK beta packages and the temporary npm build of ext-apps PR #720.
- f3ec4c5: Update the official MCP split SDK dependencies and the temporary ext-apps PR #720 build to stable 2.0.0 releases.
- da86879: Keep MCP Apps widgets mounted while Chat state changes, deliver complete tool lifecycle notifications, isolate sandbox origins, and support host-confirmed sampling, downloads, context updates, and app-provided tools.
- 3294086: Stream partial tool-call arguments into the Inspector drawer and MCP App view while the model is generating them. Anthropic tool requests now opt into eager input streaming, partial JSON healing handles code and SVG strings correctly, hosted chat accepts tool-call start/delta frames, and the view host no longer overwrites newer partial input with a stale complete-input notification.
- be2dd8e: Expose the dependency-free sandbox document builder as a focused client
  subpath and bundle it into the Inspector's Node entry so the zero-dependency
  Inspector package loads in clean installations.
- a6ec149: Fix code-mode shim generation for server and tool names containing quotes or other special characters.

## 2.0.0-beta.18

### Patch Changes

- a6ec149: Fix code-mode shim generation for server and tool names containing quotes or other special characters.

## 2.0.0-beta.17

### Patch Changes

- f3ec4c5: Update the official MCP split SDK dependencies and the temporary ext-apps PR #720 build to stable 2.0.0 releases.

## 2.0.0-beta.16

### Patch Changes

- be2dd8e: Expose the dependency-free sandbox document builder as a focused client
  subpath and bundle it into the Inspector's Node entry so the zero-dependency
  Inspector package loads in clean installations.

## 2.0.0-beta.15

### Patch Changes

- da86879: Keep MCP Apps widgets mounted while Chat state changes, deliver complete tool lifecycle notifications, isolate sandbox origins, and support host-confirmed sampling, downloads, context updates, and app-provided tools.

## 2.0.0-beta.14

### Patch Changes

- 24d2024: Make MCP Apps Chat messages await delivery, scope widget model context to the active Chat surface, and keep app-only tools out of model tool registries.

## 2.0.0-beta.13

### Patch Changes

- ac3d1eb: Harden browser launching, Inspector routes, and browser persistence. OAuth
  session values are encrypted at rest, secret connection fields are no longer
  persisted, Inspector assets and proxy/OAuth APIs are rate-limited, and CLI
  browser opening now validates HTTP(S) targets and uses shell-free launchers.

## 2.0.0-beta.12

### Patch Changes

- 95d286e: Replace the transitive `pkg.pr.new` MCP v2 preview dependencies with registry-published SDK beta packages and the temporary npm build of ext-apps PR #720.

## 2.0.0-beta.11

### Patch Changes

- eedeb4f: Restore complete Inspector relay support for MCP transport and OAuth discovery, registration, and token exchange. Keep confidential dynamic-client secrets in the server-side BFF, recover stale per-server browser OAuth and connection storage safely, isolate callback exchange from background reconnects, and tolerate unsupported optional inventory methods.

  Improve Inspector diagnostics and connection-list behavior with inline error details, a localhost recovery command for hosted callback rejections, newest-first servers, bottom scroll spacing, reliable favicon loading, and versioned revalidated standalone assets.

  Make the Inspector project-pinned local development tooling. Generated projects install `@mcp-use/inspector` as a dev dependency, and `mcp-use dev` dynamically calls its framework-neutral `mountInspector()` on the existing listener. The installed package now owns the only MCP/OAuth proxy and serves its `dist/app` browser bundle locally with no remote application fallback; production handlers no longer expose an Inspector shell or duplicate proxy implementation.

## 2.0.0-beta.10

### Patch Changes

- a3d8591: Make Inspector connection modes authoritative for MCP proxy routing. Auto mode now attempts a direct browser connection before falling back to the configured CORS proxy, Direct mode never uses or falls back to the proxy, and Proxy mode uses it immediately. Clear stale proxy settings when an existing Inspector connection changes modes, keep the server's built-in Inspector on direct origin-level OAuth metadata discovery when no proxy backend is mounted, bypass the browser HTTP cache for OAuth metadata so Origin-specific CORS responses cannot be reused across Inspector origins, make the server-tile Authenticate action clear stored OAuth discovery before starting a fresh flow, and discard authorization-server-generated client secrets from public browser DCR results instead of persisting them.

## 2.0.0-beta.9

### Patch Changes

- f3fc8da: Surface manual browser OAuth failures immediately instead of treating them as popup handoffs.

## 2.0.0-beta.8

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

## 2.0.0-beta.7

### Patch Changes

- bef150a: Expose the OAuth protected-resource URL with React auth tokens for consumers that perform server-side token refresh.

## 2.0.0-beta.6

### Patch Changes

- 7826695: Ship a Next.js drop-in adapter and harden sandbox view loading in the React client.

  **mcp-use**
  - Add `mcp-use/next` with `withMcpUse` and `createNextHandler` so MCP servers can mount inside Next.js App Router projects.
  - Teach `mcp-use dev` / `mcp-use build` to discover `--mcp-dir` / `--views-dir`, load Next-style `.env*` files, and shim Next server-only modules when building standalone from a Next host.
  - Add Next.js drop-in and standalone examples plus CI verification for the example suite.

  **@mcp-use/client**
  - Load blob sandboxes via `iframe.srcdoc` and delay blob URL revocation so React StrictMode remounts do not break view rendering.

## 2.0.0-beta.5

### Patch Changes

- c878835: Fix duplicated public assets in production builds and remove Scarf telemetry.

  **mcp-use**
  - Set `publicDir: false` on all Vite build steps so project `public/` is copied only to `.mcp-use/build/views/public/` (not duplicated at the build root or inside each view outDir).
  - Raise the view client build `chunkSizeWarningLimit` to reduce noisy warnings for large view bundles.

  **@mcp-use/client**
  - Remove Scarf download telemetry (`captureScarf`, beacon helpers, and related storage); PostHog remains the sole telemetry provider.

  **@mcp-use/inspector**
  - Drop inspector package-download Scarf tracking on init; update README and e2e docs to reflect PostHog-only telemetry.

## 2.0.0-beta.4

### Patch Changes

- 3294086: Stream partial tool-call arguments into the Inspector drawer and MCP App view while the model is generating them. Anthropic tool requests now opt into eager input streaming, partial JSON healing handles code and SVG strings correctly, hosted chat accepts tool-call start/delta frames, and the view host no longer overwrites newer partial input with a stale complete-input notification.

## 2.0.0-beta.3

### Minor Changes

- f259641: Align view authoring layout, typing shims, and local dev host behavior across the v2 stack.

  **mcp-use**
  - Move file-based view sources from `resources/` to `views/` (wire exposure stays MCP resources).
  - Replace root `tools.d.ts` with `mcp-env.d.ts`, adding CSS module typing plus the live `Register` import shim; dev/build create it exclusively when absent.
  - Simplify favicon selection to the first icon (or explicit `favicon` config).
  - Auto-respawn the dev tunnel on disconnect with exponential backoff and subdomain fallback.

  **@mcp-use/client**
  - Add `mockOpenAiFileApis` on `ViewRenderer` and export `injectOpenAiFileApis` so `useFiles()` works in inspector and other local hosts.
  - Advertise host `message` capability by default.

  **@mcp-use/inspector**
  - Enable `mockOpenAiFileApis` in view preview and standalone host props.

  **create-mcp-use-app**
  - Refresh starter, blank, and MCP Apps scaffolds for `views/`, `mcp-env.d.ts`, webp demo assets, and the expanded product-search carousel template.

## 2.0.0-beta.2

### Patch Changes

- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.

## 2.0.0-beta.1

### Patch Changes

- c7accd6: Fix standalone Inspector OAuth and CDN delivery.

  **@mcp-use/inspector**
  - Serve the built UI from `dist/cdn/` locally in standalone mode (`pnpm start` / `npx`); embedded mounts still default to jsDelivr `@beta`.
  - Point `pnpm start` at `dist/cli.js` so standalone runs the full proxy + OAuth BFF shell.
  - Skip `dev/info` tunnel probes in standalone mode (route exists only under `mcp-use dev`).
  - Simplify e2e matrix: builtin/prod modes rely on in-process static assets instead of a separate CDN fixture server.
  - Document jsDelivr-first embedding vs local standalone in `docs/inspector/integration.mdx`.

  **@mcp-use/client**
  - Fix Linear (and other OAuth) redirect flows: do not auto-connect saved MCP servers on `/oauth/callback`, which overwrote the PKCE verifier before token exchange.
  - Stop HEAD health-check polling after a 405/404 from servers that only accept POST (reduces console noise for providers like Linear).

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

- 0d9dd27: Default `jsonSchemaValidator` (`DialectJsonSchemaValidator`) now accepts JSON Schema draft-04/-07/2019-09 dialects emitted by v1-era servers, fixing `InvalidParams` on `callTool` for tools with `outputSchema` (issue #1839).
