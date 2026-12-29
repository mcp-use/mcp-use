# mcp-use

## 2.15.0

### Minor Changes

- 0fe5fa1: Add experimental MCP Tasks to servers, so a tool can answer at once and finish its work later. Set `tasks: {}`, then call `ctx.tasks.create()` in a tool. Use `server.tasks.handle(taskId)` to finish a task from a queue or another instance.

  Tasks live in memory by default. Set `tasks.store` to share task state across server instances.

- 0fe5fa1: On `mixedAuth` servers with `tasks`, let signed-out callers follow tasks started by `noauth` tools. Tasks of signed-in users stay private.

### Patch Changes

- 0fe5fa1: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
- 0fe5fa1: Fix `redisStorage` with ioredis clients. Every storage call failed with "command.setReplyContext is not a function".
- 0fe5fa1: Move user identity resolution out of Events into a shared internal module. No behavior change.
- 0fe5fa1: Keep progress updates in order across handles on the same server instance. Report working task IDs before the first poll and enforce the total deadline even when the server returns a late result. The Inspector retains up to 100 finished runs per server and 200 activity entries per run, keeping active runs available.
- 0fe5fa1: Follow MCP Tasks even with a manually declared Tasks capability. Cancel active work when a progress or input callback fails, and reject task lookups after server shutdown. Clarify the screenshot timeout and the lifetime of Inspector run history.
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
- Updated dependencies [0fe5fa1]
  - @mcp-use/inspector@20.6.0
  - @mcp-use/cli@5.7.1

## 2.15.0-canary.4

### Patch Changes

- Updated dependencies
- Updated dependencies [13b723e]
  - @mcp-use/inspector@20.6.0-canary.4
  - @mcp-use/cli@5.7.1-canary.3

## 2.15.0-canary.3

### Patch Changes

- 9263a7e: Keep progress updates in order across handles on the same server instance. Report working task IDs before the first poll and enforce the total deadline even when the server returns a late result. The Inspector retains up to 100 finished runs per server and 200 activity entries per run, keeping active runs available.
- Updated dependencies [9263a7e]
  - @mcp-use/inspector@20.6.0-canary.3
  - @mcp-use/cli@5.7.1-canary.2

## 2.15.0-canary.2

### Patch Changes

- d011284: Follow MCP Tasks even with a manually declared Tasks capability. Cancel active work when a progress or input callback fails, and reject task lookups after server shutdown. Clarify the screenshot timeout and the lifetime of Inspector run history.
- Updated dependencies [d011284]
  - @mcp-use/cli@5.7.1-canary.2
  - @mcp-use/inspector@20.6.0-canary.2

## 2.15.0-canary.1

### Minor Changes

- fffaefd: Add experimental MCP Tasks to servers, so a tool can answer at once and finish its work later. Set `tasks: {}`, then call `ctx.tasks.create()` in a tool. Use `server.tasks.handle(taskId)` to finish a task from a queue or another instance.

  Tasks live in memory by default. Set `tasks.store` to share task state across server instances.

- 7d2b037: On `mixedAuth` servers with `tasks`, let signed-out callers follow tasks started by `noauth` tools. Tasks of signed-in users stay private.

### Patch Changes

- ebe4405: Fix `redisStorage` with ioredis clients. Every storage call failed with "command.setReplyContext is not a function".
- c6a84b5: Move user identity resolution out of Events into a shared internal module. No behavior change.
- Updated dependencies [8b23228]
- Updated dependencies [8b23228]
  - @mcp-use/inspector@20.6.0-canary.1
  - @mcp-use/cli@5.7.1-canary.1

## 2.14.1-canary.0

### Patch Changes

- 834667a: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
- Updated dependencies [834667a]
  - @mcp-use/cli@5.7.1-canary.0
  - @mcp-use/inspector@20.5.1-canary.0

## 2.14.0

### Minor Changes

- e1b912c: Servers with MCP App views now advertise `io.modelcontextprotocol/ui` with empty settings. Application extensions can require Views and wrap reads of both current and cached view URIs. Existing `view` declarations keep working without configuration changes.

  On mixed-auth servers, resources and templates that handle cached view URIs retain their normal sign-in and scope requirements.

- e1b912c: Add custom methods, advertise capabilities and wrap incoming requests with the experimental `extensions` option on `MCPServer`. Import `ServerExtension` and `ServerExtensionContext` directly from `mcp-use`.
- e1b912c: Skill manifests include byte sizes and SHA-256 digests so clients can verify files. On `2026-07-28`, catalog responses also include cache hints.

  The CLI validates skills during development and builds. Quote numbers and booleans in `metadata` so all values are strings. Each skill defaults to a limit of 512 files and 16 MiB. Discovery skips hidden entries and symbolic links.

### Patch Changes

- e1b912c: Use extension middleware to wrap Events methods on `2026-07-28`. ChatGPT clients that use `initialize` still receive webhook catalogs and JSON replies. Setting `legacy: "reject"` now rejects legacy Events requests too.
- e1b912c: Filter tool, prompt and resource lists without losing pagination or response metadata. List filters and cached view lookups now use public request middleware.
- Updated dependencies [e1b912c]
- Updated dependencies [e1b912c]
- Updated dependencies [e1b912c]
- Updated dependencies [e1b912c]
  - @mcp-use/cli@5.7.0
  - @mcp-use/inspector@20.5.0

## 2.14.0-canary.1

### Patch Changes

- Updated dependencies [85312d2]
  - @mcp-use/inspector@20.5.0-canary.1
  - @mcp-use/cli@5.7.0-canary.1

## 2.14.0-canary.0

### Minor Changes

- 67c55be: Servers with MCP App views now advertise `io.modelcontextprotocol/ui` with empty settings. Application extensions can require Views and wrap reads of both current and cached view URIs. Existing `view` declarations keep working without configuration changes.

  On mixed-auth servers, resources and templates that handle cached view URIs retain their normal sign-in and scope requirements.

- 425294f: Add custom methods, advertise capabilities and wrap incoming requests with the experimental `extensions` option on `MCPServer`. Import `ServerExtension` and `ServerExtensionContext` directly from `mcp-use`.
- 780c443: Skill manifests include byte sizes and SHA-256 digests so clients can verify files. On `2026-07-28`, catalog responses also include cache hints.

  The CLI validates skills during development and builds. Quote numbers and booleans in `metadata` so all values are strings. Each skill defaults to a limit of 512 files and 16 MiB. Discovery skips hidden entries and symbolic links.

### Patch Changes

- dfba5f1: Use extension middleware to wrap Events methods on `2026-07-28`. ChatGPT clients that use `initialize` still receive webhook catalogs and JSON replies. Setting `legacy: "reject"` now rejects legacy Events requests too.
- 4ad523d: Filter tool, prompt and resource lists without losing pagination or response metadata. List filters and cached view lookups now use public request middleware.
- Updated dependencies [0fc1d49]
- Updated dependencies [9e5940b]
- Updated dependencies [780c443]
  - @mcp-use/cli@5.7.0-canary.0
  - @mcp-use/inspector@20.4.5-canary.0

## 2.13.4

### Patch Changes

- fa9140f: Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies [fa9140f]
- Updated dependencies [fa9140f]
  - @mcp-use/inspector@20.4.4
  - @mcp-use/cli@5.6.4

## 2.13.4-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies [10d4a11]
- Updated dependencies
  - @mcp-use/inspector@20.4.4-canary.0
  - @mcp-use/cli@5.6.4-canary.0

## 2.13.3

### Patch Changes

- Updated dependencies [cc54c01]
- Updated dependencies [cc54c01]
  - @mcp-use/inspector@20.4.3
  - @mcp-use/cli@5.6.3

## 2.13.3-canary.0

### Patch Changes

- Updated dependencies [bdff883]
- Updated dependencies
  - @mcp-use/inspector@20.4.3-canary.0
  - @mcp-use/cli@5.6.3-canary.0

## 2.13.2

### Patch Changes

- 9772cc9: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.
- Updated dependencies [9772cc9]
- Updated dependencies [9772cc9]
  - @mcp-use/cli@5.6.2
  - @mcp-use/inspector@20.4.2

## 2.13.2-canary.1

### Patch Changes

- c3fea2f: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.
- Updated dependencies [c3fea2f]
  - @mcp-use/cli@5.6.2-canary.1
  - @mcp-use/inspector@20.4.2-canary.1

## 2.13.2-canary.0

### Patch Changes

- Updated dependencies
  - @mcp-use/cli@5.6.2-canary.0
  - @mcp-use/inspector@20.4.2-canary.0

## 2.13.1

### Patch Changes

- 218c94a: MCP Events (experimental): when `onSubscribe` refuses a webhook renewal with an `EventsError`, the existing subscription is deleted, so deliveries stop at once instead of at expiry. New and renewed subscriptions always expire: `ttlMs: null` gets the default lifetime (`events.defaultTtlMs`, 24 hours) instead of never expiring. Subscriptions already stored with no expiry keep it until they are renewed or unsubscribed. `mcp-use dev` now sets `MCP_USE_EVENTS_INSECURE=1` unless `.env` sets it, including with `--tunnel` or a non-loopback `--host`, so a tunnel started from the Inspector behaves the same as `--tunnel`; it prints a warning when a tunnel starts or `--host` is not loopback. Set `MCP_USE_EVENTS_INSECURE=0` in `.env` to keep the production checks.
- Updated dependencies [218c94a]
- Updated dependencies [218c94a]
- Updated dependencies [218c94a]
  - @mcp-use/cli@5.6.1
  - @mcp-use/inspector@20.4.1

## 2.13.1-canary.1

### Patch Changes

- 1a6a4f0: MCP Events (experimental): when `onSubscribe` refuses a webhook renewal with an `EventsError`, the existing subscription is deleted, so deliveries stop at once instead of at expiry. New and renewed subscriptions always expire: `ttlMs: null` gets the default lifetime (`events.defaultTtlMs`, 24 hours) instead of never expiring. Subscriptions already stored with no expiry keep it until they are renewed or unsubscribed. `mcp-use dev` now sets `MCP_USE_EVENTS_INSECURE=1` unless `.env` sets it, including with `--tunnel` or a non-loopback `--host`, so a tunnel started from the Inspector behaves the same as `--tunnel`; it prints a warning when a tunnel starts or `--host` is not loopback. Set `MCP_USE_EVENTS_INSECURE=0` in `.env` to keep the production checks.
- Updated dependencies [1a6a4f0]
  - @mcp-use/cli@5.6.1-canary.1

## 2.13.1-canary.0

### Patch Changes

- Updated dependencies [d9cd403]
- Updated dependencies
  - @mcp-use/inspector@20.4.1-canary.0
  - @mcp-use/cli@5.6.1-canary.0

## 2.13.0

### Minor Changes

- 626382e: MCP Events: `server.event()` with `emit(data, { eventId })`, served in two dialects chosen per request: ChatGPT's (webhook) and the official `io.modelcontextprotocol/events` extension (webhook and `events/poll`, `notifications/events/list_changed`, `Mcp-Name`/`Mcp-Param-*` validation, SEP error codes). Callback verification, Standard Webhooks signing with retries, memory, file (`mcp-use dev`) and Upstash REST storage (`mcp-use/events`), client poll, subscribe and webhook receiver helpers (`@mcp-use/client/events`) and `useMcpEvent` (`@mcp-use/client/react`), the Inspector Events tab, and `mcp-use client <server> events` and `mcp-use events subscriptions` CLI commands.
- 626382e: MCP Events are experimental and may change in a minor release. Event filters now see the subscriber: `match(ctx, event, args)` (replacing `matches(args, data)`) for webhook delivery and `events/poll`; a new `onSubscribe(ctx, args)` hook receives `ctx.principal` and `ctx.userId` for webhook subscriptions and `events/poll`. Throw `new EventsError("forbidden", message)` from `onSubscribe` to refuse a subscribe or poll with `-32024`.

### Patch Changes

- 626382e: MCP Events (experimental): a refused anonymous webhook subscription now explains that webhooks need an authenticated client and links to the docs (`data.docs`). With `MCP_USE_EVENTS_INSECURE=1`, `events/list` reports `_meta["com.mcp-use/events"].insecure`; the new `getEventsCatalog()` returns it, and the Inspector shows a banner that anonymous webhook subscriptions are allowed. The Inspector now loads the events catalog on connect and on `notifications/events/list_changed`, so the Events tab opens with it.
- Updated dependencies [626382e]
- Updated dependencies [626382e]
- Updated dependencies [626382e]
- Updated dependencies [626382e]
- Updated dependencies [626382e]
  - @mcp-use/inspector@20.4.0
  - @mcp-use/cli@5.6.0

## 2.13.0-canary.1

### Patch Changes

- Updated dependencies [0330529]
  - @mcp-use/inspector@20.4.0-canary.1
  - @mcp-use/cli@5.6.0-canary.0

## 2.13.0-canary.0

### Minor Changes

- 9e4210b: MCP Events: `server.event()` with `emit(data, { eventId })`, served in two dialects chosen per request: ChatGPT's (webhook) and the official `io.modelcontextprotocol/events` extension (webhook and `events/poll`, `notifications/events/list_changed`, `Mcp-Name`/`Mcp-Param-*` validation, SEP error codes). Callback verification, Standard Webhooks signing with retries, memory, file (`mcp-use dev`) and Upstash REST storage (`mcp-use/events`), client poll, subscribe and webhook receiver helpers (`@mcp-use/client/events`) and `useMcpEvent` (`@mcp-use/client/react`), the Inspector Events tab, and `mcp-use client <server> events` and `mcp-use events subscriptions` CLI commands.
- fd5900f: MCP Events are experimental and may change in a minor release. Event filters now see the subscriber: `match(ctx, event, args)` (replacing `matches(args, data)`) for webhook delivery and `events/poll`; a new `onSubscribe(ctx, args)` hook receives `ctx.principal` and `ctx.userId` for webhook subscriptions and `events/poll`. Throw `new EventsError("forbidden", message)` from `onSubscribe` to refuse a subscribe or poll with `-32024`.

### Patch Changes

- fd5900f: MCP Events (experimental): a refused anonymous webhook subscription now explains that webhooks need an authenticated client and links to the docs (`data.docs`). With `MCP_USE_EVENTS_INSECURE=1`, `events/list` reports `_meta["com.mcp-use/events"].insecure`; the new `getEventsCatalog()` returns it, and the Inspector shows a banner that anonymous webhook subscriptions are allowed. The Inspector now loads the events catalog on connect and on `notifications/events/list_changed`, so the Events tab opens with it.
- Updated dependencies [fd5900f]
- Updated dependencies [4f806d7]
- Updated dependencies [9e4210b]
- Updated dependencies [fd5900f]
  - @mcp-use/inspector@20.4.0-canary.0
  - @mcp-use/cli@5.6.0-canary.0

## 2.12.11

### Patch Changes

- Updated dependencies [5564559]
- Updated dependencies [5564559]
- Updated dependencies [5564559]
- Updated dependencies [5564559]
- Updated dependencies [5564559]
- Updated dependencies [5564559]
  - @mcp-use/cli@5.5.0
  - @mcp-use/inspector@20.3.35

## 2.12.11-canary.1

### Patch Changes

- Updated dependencies [0b0f4ed]
  - @mcp-use/cli@5.5.0-canary.1

## 2.12.11-canary.0

### Patch Changes

- Updated dependencies [f26e933]
- Updated dependencies [f26e933]
- Updated dependencies [f26e933]
- Updated dependencies [f26e933]
- Updated dependencies
  - @mcp-use/cli@5.5.0-canary.0
  - @mcp-use/inspector@20.3.35-canary.0

## 2.12.10

### Patch Changes

- 7f2abf9: Keep production view resource paths stable across deploys. The path is now always `ui://views/<name>.html`, and production sends the build ID as a `?v=<build ID>` cache key instead of putting it in the path. Reads ignore the `?v=` value, and the `ui://views/<name>-<build ID>.html` URIs from 2.12 still resolve, so a host that reads a URI from an older tool catalog, such as a published ChatGPT app, gets the current view instead of resource-not-found. On `mixedAuth` servers those URIs of tool-bound views are readable signed out like the current one; unbound views stay gated.
- Updated dependencies [7f2abf9]
- Updated dependencies [7f2abf9]
- Updated dependencies [7f2abf9]
- Updated dependencies [7f2abf9]
  - @mcp-use/cli@5.4.1
  - @mcp-use/inspector@20.3.34

## 2.12.10-canary.2

### Patch Changes

- d68aa66: Keep production view resource paths stable across deploys. The path is now always `ui://views/<name>.html`, and production sends the build ID as a `?v=<build ID>` cache key instead of putting it in the path. Reads ignore the `?v=` value, and the `ui://views/<name>-<build ID>.html` URIs from 2.12 still resolve, so a host that reads a URI from an older tool catalog, such as a published ChatGPT app, gets the current view instead of resource-not-found. On `mixedAuth` servers those URIs of tool-bound views are readable signed out like the current one; unbound views stay gated.

## 2.12.10-canary.1

### Patch Changes

- Updated dependencies [3d64137]
- Updated dependencies [fc3efbe]
  - @mcp-use/cli@5.4.1-canary.1

## 2.12.10-canary.0

### Patch Changes

- Updated dependencies
- Updated dependencies [e65dff6]
  - @mcp-use/cli@5.4.1-canary.0
  - @mcp-use/inspector@20.3.34-canary.0

## 2.12.9

### Patch Changes

- Updated dependencies [9663941]
- Updated dependencies [9663941]
- Updated dependencies [9663941]
- Updated dependencies [9663941]
  - @mcp-use/cli@5.4.0
  - @mcp-use/inspector@20.3.33

## 2.12.9-canary.0

### Patch Changes

- Updated dependencies [d1fc432]
- Updated dependencies [d315301]
- Updated dependencies [d1fc432]
- Updated dependencies
  - @mcp-use/cli@5.4.0-canary.0
  - @mcp-use/inspector@20.3.33-canary.0

## 2.12.8

### Patch Changes

- Updated dependencies [343a803]
- Updated dependencies [343a803]
  - @mcp-use/cli@5.3.0
  - @mcp-use/inspector@20.3.32

## 2.12.8-canary.0

### Patch Changes

- Updated dependencies [2104fb8]
- Updated dependencies
  - @mcp-use/cli@5.3.0-canary.0
  - @mcp-use/inspector@20.3.32-canary.0

## 2.12.7

### Patch Changes

- Updated dependencies [33279c8]
- Updated dependencies [33279c8]
  - @mcp-use/cli@5.2.0
  - @mcp-use/inspector@20.3.31

## 2.12.7-canary.0

### Patch Changes

- Updated dependencies [c5d21ce]
- Updated dependencies
  - @mcp-use/cli@5.2.0-canary.0
  - @mcp-use/inspector@20.3.31-canary.0

## 2.12.6

### Patch Changes

- 4b2e49e: Release pending canary improvements on top of the 2.12.5 CSP hotfix.
- 4b2e49e: Keep binary request bodies intact under Node. `toWebRequest` decoded every request body as UTF-8 text, so bytes that aren't valid UTF-8, such as a file uploaded to a custom route, reached the handler replaced with U+FFFD. This affected `listen()`, `mcp-use start`, `mcp-use dev`, and `toNodeHandler`/`toWebRequest` from `mcp-use/node`. The body is now passed on as the bytes that were received.
- 4b2e49e: Rebuild bundled workspace code and synchronize published internal package metadata.
- 4b2e49e: Stop the server's usage telemetry from reading `globalThis.localStorage`. On Node 25 the opt-out check printed `Warning: --localstorage-file was provided without a valid path` on a server's first request. Turn telemetry off with `MCP_USE_ANONYMIZED_TELEMETRY=false`; the server no longer reads that setting from `localStorage`.
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
- Updated dependencies [4b2e49e]
  - @mcp-use/cli@5.1.1
  - @mcp-use/inspector@20.3.30

## 2.12.6-canary.0

### Patch Changes

- Release pending canary improvements on top of the 2.12.5 CSP hotfix.
- Updated dependencies [136c9e3]
  - @mcp-use/inspector@20.3.30-canary.5

## 2.12.5

### Patch Changes

- 6e08b9d: Omit `frameDomains` and `baseUriDomains` from view CSP metadata when their merged lists are empty, including explicitly configured empty arrays.

## 2.12.5-canary.9

### Patch Changes

- Updated dependencies [620471f]
  - @mcp-use/inspector@20.3.30-canary.4
  - @mcp-use/cli@5.1.1-canary.5

## 2.12.5-canary.8

### Patch Changes

- Updated dependencies [0130e50]
  - @mcp-use/cli@5.1.1-canary.5

## 2.12.5-canary.7

### Patch Changes

- Updated dependencies [c8f90f5]
  - @mcp-use/cli@5.1.1-canary.4

## 2.12.5-canary.6

### Patch Changes

- Updated dependencies [018ba48]
  - @mcp-use/cli@5.1.1-canary.3

## 2.12.5-canary.5

### Patch Changes

- Updated dependencies [9eba5b3]
  - @mcp-use/cli@5.1.1-canary.2

## 2.12.5-canary.4

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.30-canary.3
  - @mcp-use/cli@5.1.1-canary.1

## 2.12.5-canary.3

### Patch Changes

- c4c27e0: Stop the server's usage telemetry from reading `globalThis.localStorage`. On Node 25 the opt-out check printed `Warning: --localstorage-file was provided without a valid path` on a server's first request. Turn telemetry off with `MCP_USE_ANONYMIZED_TELEMETRY=false`; the server no longer reads that setting from `localStorage`.
- Updated dependencies [c4c27e0]
- Updated dependencies
  - @mcp-use/cli@5.1.1-canary.1
  - @mcp-use/inspector@20.3.30-canary.2

## 2.12.5-canary.2

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.30-canary.1
  - @mcp-use/cli@5.1.1-canary.0

## 2.12.5-canary.1

### Patch Changes

- 353790c: Keep binary request bodies intact under Node. `toWebRequest` decoded every request body as UTF-8 text, so bytes that aren't valid UTF-8, such as a file uploaded to a custom route, reached the handler replaced with U+FFFD. This affected `listen()`, `mcp-use start`, `mcp-use dev`, and `toNodeHandler`/`toWebRequest` from `mcp-use/node`. The body is now passed on as the bytes that were received.

## 2.12.5-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@5.1.1-canary.0
  - @mcp-use/inspector@20.3.30-canary.0

## 2.12.4

### Patch Changes

- 654523d: Add `mcp-use feedback send` for explicit CLI reports to PostHog, with a single positional message, anonymous identity, JSON receipts, bounded delivery, and actionable errors. Keep report contents separate from passive usage analytics and document the command for people and coding agents.
- 654523d: Add `mcp-use analytics catalog` and `analytics query` for live schema discovery and scoped read-only ClickHouse SQL through Manufact Cloud. Include time and branch selection, bounded results, JSON metadata, and a bundled `manufact-analytics` skill with SQL and interpretation guidance.
- 654523d: Track anonymous CLI adoption and command usage in PostHog with a persistent random installation ID, allowlisted command names, version/platform metadata, and CI filtering. Honor MCP_USE_ANONYMIZED_TELEMETRY=false and DO_NOT_TRACK=1, omit argument values, and keep capture failures silent and bounded.
- 654523d: Link the landing page to the server's Inspector only when the CLI has mounted it. Pass its request-resolved URL through landing data and the optional `inspectorUrl` input to `getInstallTargets()`, keeping the hosted Inspector fallback for plain servers, `dev --no-inspector`, and `start` without `--with-inspector`. Mounted links prefill the MCP endpoint and open the Chat tab.
- 654523d: Automatically version production view resource URIs with the build ID, keeping tool metadata, tool results, registered resources, and OAuth view access consistent. Every replica of a build shares the same URI, and a new build gets a fresh host cache key. Development view URIs remain unversioned.
- Updated dependencies [654523d]
- Updated dependencies [654523d]
- Updated dependencies [654523d]
- Updated dependencies [654523d]
- Updated dependencies [654523d]
- Updated dependencies [654523d]
- Updated dependencies [654523d]
- Updated dependencies [654523d]
  - @mcp-use/cli@5.1.0
  - @mcp-use/inspector@20.3.29

## 2.12.4-canary.4

### Patch Changes

- 98a1850: Link the landing page to the server's Inspector only when the CLI has mounted it. Pass its request-resolved URL through landing data and the optional `inspectorUrl` input to `getInstallTargets()`, keeping the hosted Inspector fallback for plain servers, `dev --no-inspector`, and `start` without `--with-inspector`. Mounted links prefill the MCP endpoint and open the Chat tab.
- Updated dependencies [98a1850]
  - @mcp-use/cli@5.1.0-canary.4

## 2.12.4-canary.3

### Patch Changes

- 3860a16: Automatically version production view resource URIs with the build ID, keeping tool metadata, tool results, registered resources, and OAuth view access consistent. Every replica of a build shares the same URI, and a new build gets a fresh host cache key. Development view URIs remain unversioned.
- Updated dependencies [3860a16]
  - @mcp-use/cli@5.1.0-canary.3

## 2.12.4-canary.2

### Patch Changes

- Updated dependencies [a610070]
  - @mcp-use/cli@5.1.0-canary.2

## 2.12.4-canary.1

### Patch Changes

- a22376b: Add `mcp-use feedback send` for explicit CLI reports to PostHog, with a single positional message, anonymous identity, JSON receipts, bounded delivery, and actionable errors. Keep report contents separate from passive usage analytics and document the command for people and coding agents.
- 3169325: Add `mcp-use analytics catalog` and `analytics query` for live schema discovery and scoped read-only ClickHouse SQL through Manufact Cloud. Include time and branch selection, bounded results, JSON metadata, and a bundled `manufact-analytics` skill with SQL and interpretation guidance.
- 4859469: Track anonymous CLI adoption and command usage in PostHog with a persistent random installation ID, allowlisted command names, version/platform metadata, and CI filtering. Honor MCP_USE_ANONYMIZED_TELEMETRY=false and DO_NOT_TRACK=1, omit argument values, and keep capture failures silent and bounded.
- Updated dependencies [a22376b]
- Updated dependencies [3169325]
- Updated dependencies [4859469]
  - @mcp-use/cli@5.1.0-canary.1

## 2.12.4-canary.0

### Patch Changes

- Updated dependencies [f1da1fa]
- Updated dependencies
  - @mcp-use/cli@5.0.1-canary.0
  - @mcp-use/inspector@20.3.29-canary.0

## 2.12.3

### Patch Changes

- d57fa5e: Rewrite the Manufact Cloud CLI for agents with typed requests, consistent JSON results and errors, framework-independent deployment, project links in .manufact, scoped environment variables, and Cloud management commands. Install the version-matched Manufact Cloud skill with skills install. Update the framework's bundled CLI without changing its server APIs.
- e16c952: Run `resources/read` middleware, observers, and usage telemetry for view resources (`ui://views/<name>.html`). View reads previously skipped the middleware chain, so access checks and result changes in `server.use("mcp:resources/read", ...)` did not apply to them. View reads now set `ctx.view` (`{ name }`) on the `resources/read` context. On `mixedAuth` servers, hosts read views before sign-in, so `resources/read` middleware can now see a view read with `ctx.auth` undefined; check `ctx.view` before requiring `ctx.auth`.
- Updated dependencies [b97451e]
- Updated dependencies [a9b6557]
- Updated dependencies [715874b]
- Updated dependencies [9be9d1f]
- Updated dependencies [4c747f7]
- Updated dependencies [d57fa5e]
- Updated dependencies [b085554]
- Updated dependencies [680943b]
- Updated dependencies [ae8c4b8]
- Updated dependencies [8e566cb]
- Updated dependencies
- Updated dependencies [30784bc]
  - @mcp-use/cli@5.0.0
  - @mcp-use/inspector@20.3.28

## 2.12.3-canary.2

### Patch Changes

- d57fa5e: Rewrite the Manufact Cloud CLI for agents with typed requests, consistent JSON results and errors, framework-independent deployment, project links in .manufact, scoped environment variables, and Cloud management commands. Install the version-matched Manufact Cloud skill with skills install. Update the framework's bundled CLI without changing its server APIs.
- Updated dependencies [b97451e]
- Updated dependencies [a9b6557]
- Updated dependencies [715874b]
- Updated dependencies [9be9d1f]
- Updated dependencies [4c747f7]
- Updated dependencies [d57fa5e]
- Updated dependencies [b085554]
- Updated dependencies [680943b]
- Updated dependencies [ae8c4b8]
  - @mcp-use/cli@5.0.0-canary.1

## 2.12.3-canary.1

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.28-canary.1

## 2.12.3-canary.0

### Patch Changes

- e16c952: Run `resources/read` middleware, observers, and usage telemetry for view resources (`ui://views/<name>.html`). View reads previously skipped the middleware chain, so access checks and result changes in `server.use("mcp:resources/read", ...)` did not apply to them. View reads now set `ctx.view` (`{ name }`) on the `resources/read` context. On `mixedAuth` servers, hosts read views before sign-in, so `resources/read` middleware can now see a view read with `ctx.auth` undefined; check `ctx.view` before requiring `ctx.auth`.
- Updated dependencies
  - @mcp-use/cli@4.5.6-canary.0
  - @mcp-use/inspector@20.3.28-canary.0

## 2.12.2

### Patch Changes

- 7f9027f: `CSP_URLS` now only adds domains to a view's `connectDomains` and `resourceDomains`. It no longer fills `frameDomains` or `baseUriDomains`, which ChatGPT app review reads as a request to embed third-party iframes. Set `CSP_FRAME_DOMAINS` or `CSP_BASE_URI_DOMAINS`, or a view's `csp`, to declare those explicitly.
- Updated dependencies [7f9027f]
  - @mcp-use/cli@4.5.5
  - @mcp-use/inspector@20.3.27

## 2.12.2-canary.0

### Patch Changes

- d4919dd: `CSP_URLS` now only adds domains to a view's `connectDomains` and `resourceDomains`. It no longer fills `frameDomains` or `baseUriDomains`, which ChatGPT app review reads as a request to embed third-party iframes. Set `CSP_FRAME_DOMAINS` or `CSP_BASE_URI_DOMAINS`, or a view's `csp`, to declare those explicitly.
- Updated dependencies
  - @mcp-use/cli@4.5.5-canary.0
  - @mcp-use/inspector@20.3.27-canary.0

## 2.12.1

### Patch Changes

- Updated dependencies [f76d773]
- Updated dependencies [3b3910c]
  - @mcp-use/inspector@20.3.26
  - @mcp-use/cli@4.5.4

## 2.12.1-canary.0

### Patch Changes

- Updated dependencies [f76d773]
- Updated dependencies
  - @mcp-use/inspector@20.3.26-canary.0
  - @mcp-use/cli@4.5.4-canary.0

## 2.12.0

### Minor Changes

- 5a6f679: Separate View UI origins from MCP endpoint identity. Normalize HTTP(S) `view.domain` values to origins for ChatGPT and derive Claude resource domains from the full public MCP endpoint, including its path, using existing `MCP_URL` or request URL configuration. Preserve computed Claude domains and host defaults. Document migration, metadata precedence, proxy limitations, and nested-frame CSP in the SDK guide and repository agent skills.

### Patch Changes

- 5a6f679: Record anonymous landing page views in the SDK's usage telemetry. Each sampled HTML `GET` to the MCP endpoint sends a `landing.viewed` event that says whether the page is built-in or custom, whether it was served by a dev server, whether the page is public, and whether the user agent looks automated (a crawler, link unfurler, HTTP library, or missing user agent). The user agent itself is never sent. `MCP_USE_ANONYMIZED_TELEMETRY=false` turns it off along with the other usage events.
- 1589353: Require Vite 8.1.6 or newer within Vite 8 for the optional Vite integration peer, so older versions affected by development-server file access and launch-editor vulnerabilities no longer satisfy the supported range.
- 1589353: Upgrade Vite to 8.1.6 to fix development-server file access and bundled launch-editor vulnerabilities. Refresh patched transitive dependencies, including follow-redirects and markdown-it.
- Updated dependencies [5a6f679]
- Updated dependencies [5a6f679]
- Updated dependencies [1589353]
  - @mcp-use/inspector@20.3.25
  - @mcp-use/cli@4.5.3

## 2.12.0-canary.3

### Patch Changes

- d0068bc: Require Vite 8.1.6 or newer within Vite 8 for the optional Vite integration peer, so older versions affected by development-server file access and launch-editor vulnerabilities no longer satisfy the supported range.

## 2.12.0-canary.2

### Patch Changes

- 9ac5e82: Upgrade Vite to 8.1.6 to fix development-server file access and bundled launch-editor vulnerabilities. Refresh patched transitive dependencies, including follow-redirects and markdown-it.
- Updated dependencies [9ac5e82]
  - @mcp-use/cli@4.5.3-canary.1
  - @mcp-use/inspector@20.3.25-canary.2

## 2.12.0-canary.1

### Minor Changes

- 6c2eeca: Separate View UI origins from MCP endpoint identity. Normalize HTTP(S) `view.domain` values to origins for ChatGPT and derive Claude resource domains from the full public MCP endpoint, including its path, using existing `MCP_URL` or request URL configuration. Preserve computed Claude domains and host defaults. Document migration, metadata precedence, proxy limitations, and nested-frame CSP in the SDK guide and repository agent skills.

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.25-canary.1

## 2.11.3-canary.0

### Patch Changes

- 77b394e: Record anonymous landing page views in the SDK's usage telemetry. Each sampled HTML `GET` to the MCP endpoint sends a `landing.viewed` event that says whether the page is built-in or custom, whether it was served by a dev server, whether the page is public, and whether the user agent looks automated (a crawler, link unfurler, HTTP library, or missing user agent). The user agent itself is never sent. `MCP_USE_ANONYMIZED_TELEMETRY=false` turns it off along with the other usage events.
- Updated dependencies
  - @mcp-use/cli@4.5.3-canary.0
  - @mcp-use/inspector@20.3.25-canary.0

## 2.11.2

### Patch Changes

- Updated dependencies [5426c95]
- Updated dependencies [5426c95]
  - @mcp-use/inspector@20.3.24
  - @mcp-use/cli@4.5.2

## 2.11.2-canary.0

### Patch Changes

- Updated dependencies [d71db35]
- Updated dependencies
  - @mcp-use/inspector@20.3.24-canary.0
  - @mcp-use/cli@4.5.2-canary.0

## 2.11.1

### Patch Changes

- Updated dependencies [b89b9d4]
- Updated dependencies [5be7650]
- Updated dependencies [e7450b5]
- Updated dependencies [8db9382]
- Updated dependencies [0ead84c]
  - @mcp-use/inspector@20.3.23
  - @mcp-use/cli@4.5.1

## 2.11.1-canary.4

### Patch Changes

- Updated dependencies [b89b9d4]
  - @mcp-use/inspector@20.3.23-canary.3

## 2.11.1-canary.3

### Patch Changes

- Updated dependencies [e7450b5]
  - @mcp-use/inspector@20.3.23-canary.2

## 2.11.1-canary.2

### Patch Changes

- Updated dependencies [0ead84c]
  - @mcp-use/inspector@20.3.23-canary.1

## 2.11.1-canary.1

### Patch Changes

- Updated dependencies [8db9382]
  - @mcp-use/cli@4.5.1-canary.1

## 2.11.1-canary.0

### Patch Changes

- Updated dependencies [68c9e91]
- Updated dependencies
  - @mcp-use/cli@4.5.1-canary.0
  - @mcp-use/inspector@20.3.23-canary.0

## 2.11.0

### Minor Changes

- e4ff892: Customize the page a browser sees at the MCP URL with a `landing.tsx` in the MCP root. `mcp-use dev` and `mcp-use build` find it (also under `--mcp-dir`), and `mcp-use start` serves the built page. The page renders on the server and hydrates in the browser. Without `landing.tsx`, the built-in page is served as before.
  - `mcp-use/landing` adds React-free hooks for the page: `useServerInfo()`, `useToolList()`, `usePromptList()`, `useResourceList()` and `useInstallTargets()`, with the `LandingServerInfo`, `InstallTargets` and per-client target types. Server info always ships to the page; each list ships only when a module in the `landing.tsx` import graph imports its hook, and a list hook without its data throws an error that says to import it.
  - `getInstallTargets({ url, name })` returns the Claude Code, Cursor, VS Code, VS Code Insiders, ChatGPT and Manufact Inspector install links and commands, keyed by client, for use outside the server such as on a docs site. The built-in page now builds its links with it.
  - `landing.tsx` can `export const metadata` (`LandingMetadata`: `title`, `description`, `icon`, `image`) to set the page title, meta description, and Open Graph and Twitter tags. Missing fields keep the server defaults.
  - Tailwind classes work in `landing.tsx` with no CSS file, and CSS imports are bundled. In dev, edits use Fast Refresh, creating or deleting `landing.tsx` switches pages live, and a broken edit keeps serving the last working page. Builds honor `MCP_ASSETS_URL` for the page's assets.
  - Every `create-mcp-use-app` template now includes a Tailwind-styled `landing.tsx` similar to the built-in page. The `blank` and `mcp-server` templates add `react`, `react-dom`, `@types/react` and `@types/react-dom`, and every template's `tsconfig.json` typechecks `landing.tsx`.

### Patch Changes

- e4ff892: ChatGPT install steps on the landing page, in `getInstallTargets()` and in the inspector's tunnel panel follow ChatGPT's Plugins flow (Plugins → Add → Add Custom MCP Server) instead of developer mode and the Connectors tab.
- e4ff892: Tailwind fixes for `landing.tsx` pages:
  - The page now sets `data-theme` on `<html>` from the OS color scheme before the first paint and follows OS changes, so `dark:` classes work on the landing page without a theme script. A page that sets `data-theme` itself, for example from a theme toggle, keeps its value.
  - A page whose CSS imports Tailwind itself (`@import "tailwindcss"`, for `@theme`, `@utility` or a custom `dark` variant) now owns Tailwind: the CLI-managed stylesheet is left out, so only the page's copy is compiled and its `dark` variant is the only one.
  - In `mcp-use dev`, the page head links the stylesheets the page imports, so server-rendered markup no longer appears unstyled until the page's JavaScript loads.

- e4ff892: Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
- Updated dependencies [e4ff892]
  - @mcp-use/inspector@20.3.22
  - @mcp-use/cli@4.5.0

## 2.11.0-canary.10

### Patch Changes

- Updated dependencies [6d4d220]
  - @mcp-use/inspector@20.3.22-canary.9

## 2.11.0-canary.9

### Patch Changes

- Updated dependencies [8e8c70d]
  - @mcp-use/inspector@20.3.22-canary.8

## 2.11.0-canary.8

### Patch Changes

- f88a63b: Tailwind fixes for `landing.tsx` pages:
  - The page now sets `data-theme` on `<html>` from the OS color scheme before the first paint and follows OS changes, so `dark:` classes work on the landing page without a theme script. A page that sets `data-theme` itself, for example from a theme toggle, keeps its value.
  - A page whose CSS imports Tailwind itself (`@import "tailwindcss"`, for `@theme`, `@utility` or a custom `dark` variant) now owns Tailwind: the CLI-managed stylesheet is left out, so only the page's copy is compiled and its `dark` variant is the only one.
  - In `mcp-use dev`, the page head links the stylesheets the page imports, so server-rendered markup no longer appears unstyled until the page's JavaScript loads.

- Updated dependencies [f88a63b]
  - @mcp-use/cli@4.5.0-canary.4

## 2.11.0-canary.7

### Minor Changes

- 52d8d99: Customize the page a browser sees at the MCP URL with a `landing.tsx` in the MCP root. `mcp-use dev` and `mcp-use build` find it (also under `--mcp-dir`), and `mcp-use start` serves the built page. The page renders on the server and hydrates in the browser. Without `landing.tsx`, the built-in page is served as before.
  - `mcp-use/landing` adds React-free hooks for the page: `useServerInfo()`, `useToolList()`, `usePromptList()`, `useResourceList()` and `useInstallTargets()`, with the `LandingServerInfo`, `InstallTargets` and per-client target types. Server info always ships to the page; each list ships only when a module in the `landing.tsx` import graph imports its hook, and a list hook without its data throws an error that says to import it.
  - `getInstallTargets({ url, name })` returns the Claude Code, Cursor, VS Code, VS Code Insiders, ChatGPT and Manufact Inspector install links and commands, keyed by client, for use outside the server such as on a docs site. The built-in page now builds its links with it.
  - `landing.tsx` can `export const metadata` (`LandingMetadata`: `title`, `description`, `icon`, `image`) to set the page title, meta description, and Open Graph and Twitter tags. Missing fields keep the server defaults.
  - Tailwind classes work in `landing.tsx` with no CSS file, and CSS imports are bundled. In dev, edits use Fast Refresh, creating or deleting `landing.tsx` switches pages live, and a broken edit keeps serving the last working page. Builds honor `MCP_ASSETS_URL` for the page's assets.
  - Every `create-mcp-use-app` template now includes a Tailwind-styled `landing.tsx` similar to the built-in page. The `blank` and `mcp-server` templates add `react`, `react-dom`, `@types/react` and `@types/react-dom`, and every template's `tsconfig.json` typechecks `landing.tsx`.

### Patch Changes

- 52d8d99: ChatGPT install steps on the landing page, in `getInstallTargets()` and in the inspector's tunnel panel follow ChatGPT's Plugins flow (Plugins → Add → Add Custom MCP Server) instead of developer mode and the Connectors tab.
- Updated dependencies [52d8d99]
- Updated dependencies [52d8d99]
  - @mcp-use/inspector@20.3.22-canary.7
  - @mcp-use/cli@4.5.0-canary.3

## 2.10.2-canary.6

### Patch Changes

- Updated dependencies
- Updated dependencies [7ff7174]
  - @mcp-use/inspector@20.3.22-canary.6
  - @mcp-use/cli@4.4.2-canary.2

## 2.10.2-canary.5

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.22-canary.5

## 2.10.2-canary.4

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@4.4.2-canary.1
  - @mcp-use/inspector@20.3.22-canary.4

## 2.10.2-canary.3

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.22-canary.3

## 2.10.2-canary.2

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.22-canary.2

## 2.10.2-canary.1

### Patch Changes

- Updated dependencies [2a05af2]
  - @mcp-use/inspector@20.3.22-canary.1

## 2.10.2-canary.0

### Patch Changes

- Updated dependencies [bea1265]
- Updated dependencies
  - @mcp-use/cli@4.4.2-canary.0
  - @mcp-use/inspector@20.3.22-canary.0

## 2.10.1

### Patch Changes

- 96b6aa5: Rebuild bundled workspace code and synchronize published internal package metadata.
- 96b6aa5: Copy a tool view's `description` to `_meta["openai/widgetDescription"]` on the view resource, on both `resources/list` and `resources/read`, so ChatGPT gets a widget description without extra config. This restores the v1 behavior.
- Updated dependencies
- Updated dependencies [96b6aa5]
- Updated dependencies [96b6aa5]
- Updated dependencies [96b6aa5]
  - @mcp-use/inspector@20.3.21
  - @mcp-use/cli@4.4.1

## 2.10.1-canary.2

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.21-canary.2
  - @mcp-use/cli@4.4.1-canary.1

## 2.10.1-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@4.4.1-canary.1
  - @mcp-use/inspector@20.3.21-canary.1

## 2.10.1-canary.0

### Patch Changes

- 1a34fc7: Copy a tool view's `description` to `_meta["openai/widgetDescription"]` on the view resource, on both `resources/list` and `resources/read`, so ChatGPT gets a widget description without extra config. This restores the v1 behavior.
- Updated dependencies
  - @mcp-use/cli@4.4.1-canary.0
  - @mcp-use/inspector@20.3.21-canary.0

## 2.10.0

### Minor Changes

- aa78231: `mcp-use build` no longer needs the server's runtime secrets. The build evaluates the entry with `MCP_USE_PHASE=build`, and the new `isBuilding()` export of `mcp-use` lets module-scope code skip reading secrets or connecting to a database while building.

  `mcp-use build` also exits when the build finishes. Before, an entry that opened a connection at module scope, such as a Redis client, kept the build process running after it had printed its result. A failed build or dev start also prints the cause of a refused connection, which it used to print as an empty line.

- aa78231: Add `oauthProxy()` to `mcp-use/oauth`: the MCP server becomes its own OAuth authorization server in front of an identity provider without dynamic client registration, such as GitHub (`github()`) or Google (`google()`), or any OAuth 2.0 provider (`upstream()`). Clients present a client ID metadata document or register (DCR), approve a consent page the server owns (it names the server by the host of its URL, for example `mcp.acme.com`), and receive the proxy's own opaque tokens. The `clients` option limits which clients may connect, by metadata document URL or origin, or by a client defined on the server. The upstream client secret and the user's upstream tokens stay on the server, and the tokens and other proxy records are stored encrypted in a shared store (`mcp-use/oauth/storage`: Upstash, Redis, Postgres, Firestore, Cloudflare D1 or Durable Object, and an in-memory store for local development). `redisStorage` takes a connected client or a function that connects one on first use. Tools read the upstream token with `upstreamToken(ctx.auth)` or `ctx.auth.upstream`. When a sign-in or refresh fails, the server log names the cause without token or code values: the provider's own error code and description, the HTTP status and content type, an `iss` that names another issuer, or the network error. When a sign-in fails, the client's `error_description` names the provider's error code. The log also reports refused client metadata documents and stored records encrypted with a secret the server no longer has. Clients that signed in through the 1.x `oauthProxy` still send the provider's client ID and the bare server origin as the resource; while registration is on, the proxy accepts both, so those users approve the consent page once and sign in again without removing the server. Inside `mcp-use build`, where `isBuilding()` is true, `oauthProxy` requires no secret, store, or upstream client credentials, and `upstashStorage` requires no URL or token.

  OAuth providers can now register public HTTP routes from `setup()` with `host.route()`, read the mount mode as `host.mode` and the `listen()` bind address as `host.listenHost`, and compute `oauthMetadata` from the resolved resource URL. OAuth endpoints under the MCP path are never written to trace logs, and `oauthEnvironmentValue` no longer throws on runtimes without `process`.

### Patch Changes

- aa78231: Correct API reference comments. In `@mcp-use/client`, stdio `env` does not inherit the parent process environment, `defaultRequestOptions` applies only to the initial tool listing, `VMExecutorOptions.memoryLimitMb` is not enforced, and several examples referenced fields and connectors that do not exist. In `mcp-use`, legacy stateless GET, DELETE, and HEAD requests are documented as returning `204`, the `withMcpUse` defaults match the build, and the `mcp-use/vite`, `mcp-use/tanstack-start`, and `mcp-use/tanstack-start/vite` entry points now appear in the generated API reference.
- aa78231: Convert OpenAPI 3.0 boolean `exclusiveMinimum` and `exclusiveMaximum` into JSON Schema numeric bounds so `MCPServer.fromOpenAPI` accepts specs that use them instead of throwing while registering tools.
- Updated dependencies [aa78231]
- Updated dependencies [aa78231]
- Updated dependencies [aa78231]
- Updated dependencies [aa78231]
- Updated dependencies [aa78231]
- Updated dependencies [aa78231]
- Updated dependencies
- Updated dependencies [aa78231]
  - @mcp-use/cli@4.4.0
  - @mcp-use/inspector@20.3.20

## 2.10.0-canary.4

### Patch Changes

- c64b4d4: Correct API reference comments. In `@mcp-use/client`, stdio `env` does not inherit the parent process environment, `defaultRequestOptions` applies only to the initial tool listing, `VMExecutorOptions.memoryLimitMb` is not enforced, and several examples referenced fields and connectors that do not exist. In `mcp-use`, legacy stateless GET, DELETE, and HEAD requests are documented as returning `204`, the `withMcpUse` defaults match the build, and the `mcp-use/vite`, `mcp-use/tanstack-start`, and `mcp-use/tanstack-start/vite` entry points now appear in the generated API reference.
- Updated dependencies
  - @mcp-use/cli@4.4.0-canary.2
  - @mcp-use/inspector@20.3.20-canary.3

## 2.10.0-canary.3

### Minor Changes

- 3e9bc30: `mcp-use build` no longer needs the server's runtime secrets. The build evaluates the entry with `MCP_USE_PHASE=build`, and the new `isBuilding()` export of `mcp-use` lets module-scope code skip reading secrets or connecting to a database while building.

  `mcp-use build` also exits when the build finishes. Before, an entry that opened a connection at module scope, such as a Redis client, kept the build process running after it had printed its result. A failed build or dev start also prints the cause of a refused connection, which it used to print as an empty line.

- d6ad3db: Add `oauthProxy()` to `mcp-use/oauth`: the MCP server becomes its own OAuth authorization server in front of an identity provider without dynamic client registration, such as GitHub (`github()`) or Google (`google()`), or any OAuth 2.0 provider (`upstream()`). Clients present a client ID metadata document or register (DCR), approve a consent page the server owns (it names the server by the host of its URL, for example `mcp.acme.com`), and receive the proxy's own opaque tokens. The `clients` option limits which clients may connect, by metadata document URL or origin, or by a client defined on the server. The upstream client secret and the user's upstream tokens stay on the server, and the tokens and other proxy records are stored encrypted in a shared store (`mcp-use/oauth/storage`: Upstash, Redis, Postgres, Firestore, Cloudflare D1 or Durable Object, and an in-memory store for local development). `redisStorage` takes a connected client or a function that connects one on first use. Tools read the upstream token with `upstreamToken(ctx.auth)` or `ctx.auth.upstream`. When a sign-in or refresh fails, the server log names the cause without token or code values: the provider's own error code and description, the HTTP status and content type, an `iss` that names another issuer, or the network error. When a sign-in fails, the client's `error_description` names the provider's error code. The log also reports refused client metadata documents and stored records encrypted with a secret the server no longer has. Clients that signed in through the 1.x `oauthProxy` still send the provider's client ID and the bare server origin as the resource; while registration is on, the proxy accepts both, so those users approve the consent page once and sign in again without removing the server. Inside `mcp-use build`, where `isBuilding()` is true, `oauthProxy` requires no secret, store, or upstream client credentials, and `upstashStorage` requires no URL or token.

  OAuth providers can now register public HTTP routes from `setup()` with `host.route()`, read the mount mode as `host.mode` and the `listen()` bind address as `host.listenHost`, and compute `oauthMetadata` from the resolved resource URL. OAuth endpoints under the MCP path are never written to trace logs, and `oauthEnvironmentValue` no longer throws on runtimes without `process`.

### Patch Changes

- Updated dependencies [3e9bc30]
- Updated dependencies [3e9bc30]
- Updated dependencies
  - @mcp-use/cli@4.4.0-canary.1
  - @mcp-use/inspector@20.3.20-canary.2

## 2.9.1-canary.2

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.20-canary.1

## 2.9.1-canary.1

### Patch Changes

- 3591976: Convert OpenAPI 3.0 boolean `exclusiveMinimum` and `exclusiveMaximum` into JSON Schema numeric bounds so `MCPServer.fromOpenAPI` accepts specs that use them instead of throwing while registering tools.

## 2.9.1-canary.0

### Patch Changes

- Updated dependencies
- Updated dependencies [884521e]
  - @mcp-use/inspector@20.3.20-canary.0
  - @mcp-use/cli@4.4.0-canary.0

## 2.9.0

### Minor Changes

- b49c5f0: Add typed `server.mentions({ name, search })` registration for composer mention search using official SDK ResourceLink results, generated schemas, and app visibility that preserves descriptor metadata.

### Patch Changes

- Updated dependencies [b49c5f0]
  - @mcp-use/cli@4.3.3
  - @mcp-use/inspector@20.3.19

## 2.9.0-canary.0

### Minor Changes

- 5a91ac3: Add typed `server.mentions({ name, search })` registration for composer mention search using official SDK ResourceLink results, generated schemas, and app visibility that preserves descriptor metadata.

### Patch Changes

- Updated dependencies
  - @mcp-use/cli@4.3.3-canary.0
  - @mcp-use/inspector@20.3.19-canary.0

## 2.8.2

### Patch Changes

- Updated dependencies [ad6ce34]
  - @mcp-use/cli@4.3.2
  - @mcp-use/inspector@20.3.18

## 2.8.2-canary.0

### Patch Changes

- Updated dependencies
  - @mcp-use/cli@4.3.2-canary.0
  - @mcp-use/inspector@20.3.18-canary.0

## 2.8.1

### Patch Changes

- 6bf3a79: Prevent request logging from buffering SSE responses so tool progress and log notifications reach clients before tool completion. SSE response bodies are skipped at every logging level, including trace, while finite JSON outcome logging is preserved.
- 6bf3a79: Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies [6bf3a79]
- Updated dependencies [6bf3a79]
- Updated dependencies [6bf3a79]
- Updated dependencies [6bf3a79]
- Updated dependencies [6bf3a79]
  - @mcp-use/cli@4.3.1
  - @mcp-use/inspector@20.3.17

## 2.8.1-canary.4

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@4.3.1-canary.3
  - @mcp-use/inspector@20.3.17-canary.2

## 2.8.1-canary.3

### Patch Changes

- Updated dependencies [45bc353]
  - @mcp-use/cli@4.3.1-canary.2

## 2.8.1-canary.2

### Patch Changes

- Updated dependencies [4d93a2e]
  - @mcp-use/cli@4.3.1-canary.1

## 2.8.1-canary.1

### Patch Changes

- Updated dependencies [53dcb47]
  - @mcp-use/inspector@20.3.17-canary.1

## 2.8.1-canary.0

### Patch Changes

- 8749db8: Prevent request logging from buffering SSE responses so tool progress and log notifications reach clients before tool completion. SSE response bodies are skipped at every logging level, including trace, while finite JSON outcome logging is preserved.
- Updated dependencies
  - @mcp-use/cli@4.3.1-canary.0
  - @mcp-use/inspector@20.3.17-canary.0

## 2.8.0

### Minor Changes

- 24bf7b0: Add `useDeepLink` to `mcp-use/react` to read initial and subsequent ChatGPT deep-link URLs through the existing MCP App connection.
- 24bf7b0: Activate native delivery only for committed hook consumers, limit image inputs to 10 MiB of decoded bytes, and keep development diagnostics free of content-derived hashes and duplicate HMR forwarding.

  Add useModelContext for keyed native text, image, resource-link, and embedded-resource attachments, with automatic activation and internal capability checks. Named content types expose friendly presentation on both input and restored output; image inputs accept public-asset source paths or native base64 bytes, and text thumbnails share Image's public-path resolution. Pending image preparation is cancelled by replacement, removal, or clear without restoring stale evidence. Definite delivery failures retain selection for the next valid mutation, while uncertain writes remain blocked without a public retry control. Legacy-only views retain their transport; native activation preserves visible projections and rejects unsafe handoff from model-visible widget persistence.

  Pre-bundle the model-context schema dependency during view development so cold iframe startup does not trigger a full reload.

- 24bf7b0: Add server.settings registration for native ChatGPT plugin settings with typed primitive fields, optional layout, validated read/update tools, request context callbacks, and per-request capability advertisement. Applications retain persistence and authorization responsibilities.
- 24bf7b0: Capture the frontend named viewConfig export in development and production view manifests. Emit supported display modes and the optional initial ChatGPT display preference on served HTML resource metadata, with preference validation. OpenAI resource metadata advertises the inline/fullscreen subset while MCP Apps capabilities preserve support for other hosts, including pip.
- 24bf7b0: Add top-level tool icons to `tools/list`, including proxied tools and public-relative icon assets. Demonstrate themed entrypoint icons in Bookshop and document the tool, entrypoint, and server branding fields.
- 24bf7b0: Add typed global, thread, and file entrypoints on tool.view, including launch-contract validation and preserved OpenAI tool metadata.

### Patch Changes

- 24bf7b0: Coordinate model context contributions through immutable send snapshots, preserve description order, and correctly handle coalesced operations, synchronous widget failures, retries, and disposal without changing existing transport defaults. Keep newer operation waiters separate from older write failures, compare Unicode object keys deterministically, fence test resets, and preserve attachment generation identity without retaining removed keys.
- 24bf7b0: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

- Updated dependencies [24bf7b0]
- Updated dependencies [24bf7b0]
- Updated dependencies [24bf7b0]
- Updated dependencies
- Updated dependencies [24bf7b0]
- Updated dependencies [24bf7b0]
  - @mcp-use/cli@4.3.0
  - @mcp-use/inspector@20.3.16

## 2.8.0-canary.1

### Patch Changes

- df6440c: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

- Updated dependencies [df6440c]
- Updated dependencies
  - @mcp-use/cli@4.3.0-canary.1
  - @mcp-use/inspector@20.3.16-canary.1

## 2.8.0-canary.0

### Minor Changes

- 7f55b34: Add `useDeepLink` to `mcp-use/react` to read initial and subsequent ChatGPT deep-link URLs through the existing MCP App connection.
- ef495f6: Activate native delivery only for committed hook consumers, limit image inputs to 10 MiB of decoded bytes, and keep development diagnostics free of content-derived hashes and duplicate HMR forwarding.

  Add useModelContext for keyed native text, image, resource-link, and embedded-resource attachments, with automatic activation and internal capability checks. Named content types expose friendly presentation on both input and restored output; image inputs accept public-asset source paths or native base64 bytes, and text thumbnails share Image's public-path resolution. Pending image preparation is cancelled by replacement, removal, or clear without restoring stale evidence. Definite delivery failures retain selection for the next valid mutation, while uncertain writes remain blocked without a public retry control. Legacy-only views retain their transport; native activation preserves visible projections and rejects unsafe handoff from model-visible widget persistence.

  Pre-bundle the model-context schema dependency during view development so cold iframe startup does not trigger a full reload.

- 319614f: Add server.settings registration for native ChatGPT plugin settings with typed primitive fields, optional layout, validated read/update tools, request context callbacks, and per-request capability advertisement. Applications retain persistence and authorization responsibilities.
- ab53ccd: Capture the frontend named viewConfig export in development and production view manifests. Emit supported display modes and the optional initial ChatGPT display preference on served HTML resource metadata, with preference validation. OpenAI resource metadata advertises the inline/fullscreen subset while MCP Apps capabilities preserve support for other hosts, including pip.
- cdcfd7c: Add top-level tool icons to `tools/list`, including proxied tools and public-relative icon assets. Demonstrate themed entrypoint icons in Bookshop and document the tool, entrypoint, and server branding fields.
- 7eee612: Add typed global, thread, and file entrypoints on tool.view, including launch-contract validation and preserved OpenAI tool metadata.

### Patch Changes

- bec3491: Coordinate model context contributions through immutable send snapshots, preserve description order, and correctly handle coalesced operations, synchronous widget failures, retries, and disposal without changing existing transport defaults. Keep newer operation waiters separate from older write failures, compare Unicode object keys deterministically, fence test resets, and preserve attachment generation identity without retaining removed keys.
- Updated dependencies [ef495f6]
- Updated dependencies [ab53ccd]
- Updated dependencies
  - @mcp-use/cli@4.3.0-canary.0
  - @mcp-use/inspector@20.3.16-canary.0

## 2.7.3

### Patch Changes

- 8dc3750: Upgrade Hono to a patched release to address dependency security advisories.
- Updated dependencies [8dc3750]
- Updated dependencies [8dc3750]
- Updated dependencies [8dc3750]
- Updated dependencies [8dc3750]
  - @mcp-use/cli@4.2.1
  - @mcp-use/inspector@20.3.15

## 2.7.3-canary.3

### Patch Changes

- 2ab9dc5: Upgrade Hono to a patched release to address dependency security advisories.

## 2.7.3-canary.2

### Patch Changes

- Updated dependencies [f44450c]
  - @mcp-use/cli@4.2.1-canary.1

## 2.7.3-canary.1

### Patch Changes

- Updated dependencies [f3d4ae7]
  - @mcp-use/inspector@20.3.15-canary.1

## 2.7.3-canary.0

### Patch Changes

- Updated dependencies [0e240fc]
- Updated dependencies
  - @mcp-use/cli@4.2.1-canary.0
  - @mcp-use/inspector@20.3.15-canary.0

## 2.7.2

### Patch Changes

- cdf2cc6: Rebuild bundled workspace code and synchronize published internal package metadata.
- cdf2cc6: Rebuild bundled workspace code and synchronize published internal package metadata.
- cdf2cc6: Forward downstream cancellation signals to proxied prompt requests.
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
- Updated dependencies [cdf2cc6]
  - @mcp-use/cli@4.2.0
  - @mcp-use/inspector@20.3.14

## 2.7.2-canary.9

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.14-canary.5
  - @mcp-use/cli@4.2.0-canary.4

## 2.7.2-canary.8

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
- Updated dependencies [604b130]
  - @mcp-use/cli@4.2.0-canary.4
  - @mcp-use/inspector@20.3.14-canary.4

## 2.7.2-canary.7

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.14-canary.3

## 2.7.2-canary.6

### Patch Changes

- 77802c8: Updated dependency `vitest` to `4.1.11`.

## 2.7.2-canary.5

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.14-canary.2

## 2.7.2-canary.4

### Patch Changes

- Updated dependencies [cc3ec31]
  - @mcp-use/cli@4.2.0-canary.3

## 2.7.2-canary.3

### Patch Changes

- Updated dependencies [edf4bb4]
  - @mcp-use/cli@4.1.18-canary.2

## 2.7.2-canary.2

### Patch Changes

- 03bb362: Forward downstream cancellation signals to proxied prompt requests.

## 2.7.2-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@4.1.18-canary.1
  - @mcp-use/inspector@20.3.14-canary.1

## 2.7.2-canary.0

### Patch Changes

- Updated dependencies [ee1c64b]
- Updated dependencies
  - @mcp-use/inspector@20.3.14-canary.0
  - @mcp-use/cli@4.1.18-canary.0

## 2.7.1

### Patch Changes

- 7d71ef7: Views no longer stay pending forever when the host cancels the tool call that rendered them. When `ui/notifications/tool-cancelled` arrives before a result, `useToolContext()` now switches to `status: "error"` with a new `ToolCancelledError` (exported from `mcp-use/react`) that carries the host's `reason`. Views that already render `error.message` show the cancellation without changes. Check `error instanceof ToolCancelledError` to show a "Cancelled" state or a retry. A cancellation that arrives after a result is still ignored.

  `ToolContextError` is now `ToolError | ToolCancelledError`. Narrow with `instanceof ToolError` before reading `error.result`.

  `ViewRenderer` no longer sends `tool-cancelled` when a tool call made by the view fails. That failure already rejects the view's call, and the notification refers to the tool call that rendered the view.

- Updated dependencies [7d71ef7]
- Updated dependencies [7d71ef7]
- Updated dependencies [7d71ef7]
- Updated dependencies [7d71ef7]
- Updated dependencies
  - @mcp-use/cli@4.1.17
  - @mcp-use/inspector@20.3.13

## 2.7.1-canary.3

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.13-canary.3
  - @mcp-use/cli@4.1.17-canary.0

## 2.7.1-canary.2

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.13-canary.2

## 2.7.1-canary.1

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.13-canary.1
  - @mcp-use/cli@4.1.17-canary.0

## 2.7.1-canary.0

### Patch Changes

- a7f5b34: Views no longer stay pending forever when the host cancels the tool call that rendered them. When `ui/notifications/tool-cancelled` arrives before a result, `useToolContext()` now switches to `status: "error"` with a new `ToolCancelledError` (exported from `mcp-use/react`) that carries the host's `reason`. Views that already render `error.message` show the cancellation without changes. Check `error instanceof ToolCancelledError` to show a "Cancelled" state or a retry. A cancellation that arrives after a result is still ignored.

  `ToolContextError` is now `ToolError | ToolCancelledError`. Narrow with `instanceof ToolError` before reading `error.result`.

  `ViewRenderer` no longer sends `tool-cancelled` when a tool call made by the view fails. That failure already rejects the view's call, and the notification refers to the tool call that rendered the view.

- Updated dependencies
  - @mcp-use/cli@4.1.17-canary.0
  - @mcp-use/inspector@20.3.13-canary.0

## 2.7.0

### Minor Changes

- 3640505: Add mixed authentication to `MCPServer`: serve public, optional, and sign-in tools from one OAuth-enabled endpoint that works in Claude and ChatGPT.
  - `mixedAuth: true` on the server lets anyone connect and list tools, resources, and prompts without a token. It requires an `oauth` provider and does not make anything public.
  - A new `securitySchemes` field on tools decides who can call each tool, using the shape ChatGPT reads on `tools/list`: `[{ type: "noauth" }]` (public), `[{ type: "noauth" }, { type: "oauth2", scopes }]` (optional; the scopes are advertised and the callback checks them), or `[{ type: "oauth2", scopes }]` (sign-in with extra scopes). Omitting it means sign-in with the provider's `requiredScopes`. The new `ToolSecurityScheme` type describes the entries.
  - Resources, resource templates, and prompts always require sign-in with the provider's `requiredScopes`. Every tool's view loads signed out on a `mixedAuth` server, because ChatGPT reads the views while creating an app, before anyone signs in; the tool results stay gated.
  - A tool's `ctx.auth` is typed from its literal `securitySchemes`: required when the tool needs sign-in, possibly `undefined` when it accepts `noauth`.
  - Refused calls are answered before the callback runs, as HTTP `401`/`403` with `WWW-Authenticate` for Claude and spec clients, or as an `isError` tool result with `_meta["mcp/www_authenticate"]` for ChatGPT user agents. An invalid or expired token is always refused with `401`, even on public tools.
  - Tools advertise their resolved `securitySchemes` on `tools/list`, at the top level and in `_meta.securitySchemes`. A hand-written `_meta.securitySchemes` is still passed through unchanged and never enforced; mcp-use warns when it sits on a `mixedAuth` server or differs from a declared `securitySchemes`.
  - `oauth2` scopes also work without `mixedAuth`, adding those scopes to the endpoint-wide requirement.

  The `mixed-oauth` example now uses this API instead of a hand-rolled gate, covers every `securitySchemes` shape, sign-in resources and prompts, and views, and can run behind `mcp-use dev --tunnel` for testing in Claude and ChatGPT.

- 3640505: Add an optional `setup(host)` hook to `oauthCustomProvider`. The server runs it once while mounting, so a provider can install `mcp:` middleware, register provider-owned tools, resources, resource templates, and prompts with methods that mirror the server's, validate the application's tools with `listTools()`, and rewrite the advertised instructions. `host.mixedAuth` reports whether the server accepts signed-out clients, and provider tools accept `securitySchemes` like `server.tool()`. The `OAuthProviderHost<TUser>` type is exported from `mcp-use/oauth`.

### Patch Changes

- 3640505: Fix `ThemeProvider` remounting the view when the display mode switches between inline and fullscreen/pip. The wrapper is now always a `<div>` (`display: contents` inline), so local state and `useCallTool` results survive display mode changes (#2640).
- Updated dependencies [3640505]
- Updated dependencies [3640505]
- Updated dependencies [3640505]
  - @mcp-use/inspector@20.3.12
  - @mcp-use/cli@4.1.16

## 2.7.0-canary.3

### Minor Changes

- 6123c93: Add an optional `setup(host)` hook to `oauthCustomProvider`. The server runs it once while mounting, so a provider can install `mcp:` middleware, register provider-owned tools, resources, resource templates, and prompts with methods that mirror the server's, validate the application's tools with `listTools()`, and rewrite the advertised instructions. `host.mixedAuth` reports whether the server accepts signed-out clients, and provider tools accept `securitySchemes` like `server.tool()`. The `OAuthProviderHost<TUser>` type is exported from `mcp-use/oauth`.

## 2.7.0-canary.2

### Minor Changes

- 527b0ba: Add mixed authentication to `MCPServer`: serve public, optional, and sign-in tools from one OAuth-enabled endpoint that works in Claude and ChatGPT.
  - `mixedAuth: true` on the server lets anyone connect and list tools, resources, and prompts without a token. It requires an `oauth` provider and does not make anything public.
  - A new `securitySchemes` field on tools decides who can call each tool, using the shape ChatGPT reads on `tools/list`: `[{ type: "noauth" }]` (public), `[{ type: "noauth" }, { type: "oauth2", scopes }]` (optional; the scopes are advertised and the callback checks them), or `[{ type: "oauth2", scopes }]` (sign-in with extra scopes). Omitting it means sign-in with the provider's `requiredScopes`. The new `ToolSecurityScheme` type describes the entries.
  - Resources, resource templates, and prompts always require sign-in with the provider's `requiredScopes`. Every tool's view loads signed out on a `mixedAuth` server, because ChatGPT reads the views while creating an app, before anyone signs in; the tool results stay gated.
  - A tool's `ctx.auth` is typed from its literal `securitySchemes`: required when the tool needs sign-in, possibly `undefined` when it accepts `noauth`.
  - Refused calls are answered before the callback runs, as HTTP `401`/`403` with `WWW-Authenticate` for Claude and spec clients, or as an `isError` tool result with `_meta["mcp/www_authenticate"]` for ChatGPT user agents. An invalid or expired token is always refused with `401`, even on public tools.
  - Tools advertise their resolved `securitySchemes` on `tools/list`, at the top level and in `_meta.securitySchemes`. A hand-written `_meta.securitySchemes` is still passed through unchanged and never enforced; mcp-use warns when it sits on a `mixedAuth` server or differs from a declared `securitySchemes`.
  - `oauth2` scopes also work without `mixedAuth`, adding those scopes to the endpoint-wide requirement.

  The `mixed-oauth` example now uses this API instead of a hand-rolled gate, covers every `securitySchemes` shape, sign-in resources and prompts, and views, and can run behind `mcp-use dev --tunnel` for testing in Claude and ChatGPT.

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.12-canary.1

## 2.6.1-canary.1

### Patch Changes

- a7c0441: Fix `ThemeProvider` remounting the view when the display mode switches between inline and fullscreen/pip. The wrapper is now always a `<div>` (`display: contents` inline), so local state and `useCallTool` results survive display mode changes (#2640).

## 2.6.1-canary.0

### Patch Changes

- Updated dependencies
- Updated dependencies [7eb0466]
  - @mcp-use/inspector@20.3.12-canary.0
  - @mcp-use/cli@4.1.16-canary.0

## 2.6.0

### Minor Changes

- 4866186: Add `mcp-use/vite`, `mcp-use/tanstack-start` and `mcp-use/tanstack-start/vite` for mounting MCP servers in TanStack React Start. A dedicated MCP Vite environment reloads server code and skill/view registrations, while views share the application's browser environment for React Fast Refresh and CSS HMR. Successful server updates interrupt old requests; invalid edits retain the previous handler.

  Production builds compile views in a separate environment and embed assets and skills into the deployable server output. The route adapter uses `createTanStackStartHandler()` without importing the authored server. Configure React, CSS and aliases in the main Vite config; the previous `viewsConfig` option is no longer supported. Include a Node/Nitro example and browser checks for development HMR and source-free production deployments.

  Validate the compiled MCP server with the host's production Vite configuration, preserving custom defines, build plugins, aliases and mode-specific environment values.

### Patch Changes

- 4866186: Validate Vite integration base paths without a slow trailing-slash regular expression on long paths.
- 4866186: Rebuild bundled workspace code and synchronize published internal package metadata.
- 4866186: Keep the public chat button hidden when public chat is unavailable.
- Updated dependencies [4866186]
- Updated dependencies [4866186]
- Updated dependencies [4866186]
- Updated dependencies [4866186]
- Updated dependencies [4866186]
- Updated dependencies [4866186]
- Updated dependencies [4866186]
  - @mcp-use/cli@4.1.15
  - @mcp-use/inspector@20.3.11

## 2.6.0-canary.5

### Patch Changes

- f143d66: Validate Vite integration base paths without a slow trailing-slash regular expression on long paths.

## 2.6.0-canary.4

### Patch Changes

- 257e44a: Keep the public chat button hidden when public chat is unavailable.

## 2.6.0-canary.3

### Patch Changes

- Updated dependencies [3e8a1d6]
- Updated dependencies [01dedad]
  - @mcp-use/cli@4.1.15-canary.2

## 2.6.0-canary.2

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.3.11-canary.2
  - @mcp-use/cli@4.1.15-canary.1

## 2.6.0-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@4.1.15-canary.1
  - @mcp-use/inspector@20.3.11-canary.1

## 2.6.0-canary.0

### Minor Changes

- 02196f8: Add `mcp-use/vite`, `mcp-use/tanstack-start` and `mcp-use/tanstack-start/vite` for mounting MCP servers in TanStack React Start. A dedicated MCP Vite environment reloads server code and skill/view registrations, while views share the application's browser environment for React Fast Refresh and CSS HMR. Successful server updates interrupt old requests; invalid edits retain the previous handler.

  Production builds compile views in a separate environment and embed assets and skills into the deployable server output. The route adapter uses `createTanStackStartHandler()` without importing the authored server. Configure React, CSS and aliases in the main Vite config; the previous `viewsConfig` option is no longer supported. Include a Node/Nitro example and browser checks for development HMR and source-free production deployments.

  Validate the compiled MCP server with the host's production Vite configuration, preserving custom defines, build plugins, aliases and mode-specific environment values.

### Patch Changes

- Updated dependencies
- Updated dependencies [02196f8]
  - @mcp-use/inspector@20.3.11-canary.0
  - @mcp-use/cli@4.1.15-canary.0

## 2.5.2

### Patch Changes

- Updated dependencies [46cc2cf]
- Updated dependencies [46cc2cf]
  - @mcp-use/cli@4.1.14
  - @mcp-use/inspector@20.3.10

## 2.5.2-canary.0

### Patch Changes

- Updated dependencies
- Updated dependencies [8f7b6ac]
  - @mcp-use/cli@4.1.14-canary.0
  - @mcp-use/inspector@20.3.10-canary.0

## 2.5.1

### Patch Changes

- b1bda25: Updated dependency `next` to `^16.3.3`.
- b1bda25: Updated dependency `hono` to `^4.13.5`.
- b1bda25: Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies [b1bda25]
- Updated dependencies [b1bda25]
- Updated dependencies [b1bda25]
- Updated dependencies [b1bda25]
- Updated dependencies [b1bda25]
- Updated dependencies [b1bda25]
  - @mcp-use/inspector@20.3.9
  - @mcp-use/cli@4.1.13

## 2.5.1-canary.5

### Patch Changes

- Updated dependencies [67ba680]
  - @mcp-use/inspector@20.3.9-canary.5

## 2.5.1-canary.4

### Patch Changes

- Updated dependencies [0e5ff4b]
  - @mcp-use/inspector@20.3.9-canary.4

## 2.5.1-canary.3

### Patch Changes

- Updated dependencies [cf8ce39]
  - @mcp-use/inspector@20.3.9-canary.3

## 2.5.1-canary.2

### Patch Changes

- 9c1440a: Updated dependency `next` to `^16.3.3`.
- 99414e0: Updated dependency `hono` to `^4.13.5`.
- Updated dependencies [99414e0]
  - @mcp-use/inspector@20.3.9-canary.2

## 2.5.1-canary.1

### Patch Changes

- Updated dependencies [76a7973]
  - @mcp-use/inspector@20.3.9-canary.1

## 2.5.1-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.
- Updated dependencies
  - @mcp-use/cli@4.1.13-canary.0
  - @mcp-use/inspector@20.3.9-canary.0

## 2.5.0

### Minor Changes

- 485c79c: Show a public chat button on MCP landing pages when public chat is enabled.

### Patch Changes

- 485c79c: Fix `createJwtVerifier` reporting a malformed `resource` option as an OAuth `invalid_token` error naming the token's resource claim. A configuration mistake at server startup now throws a `TypeError`, matching `oauthCustomProvider` and the other provider URL options.
- 485c79c: Fix proxied resources losing their `annotations` and `_meta`. `ResourceDefinition` carries both and the local registration path preserves them, but the proxy mount copied only `title`, `description` and `mimeType`, so composing an upstream server through `use()` stripped its client hints and extension metadata from `resources/list`.
- 485c79c: Replace the temporary `@mcp-use/ext-apps` package alias with the official `@modelcontextprotocol/ext-apps` 2.0.0 release. The upstream release includes the SDK v2 role-isolation work previously carried by the fork.
- Updated dependencies [485c79c]
- Updated dependencies [485c79c]
- Updated dependencies [485c79c]
- Updated dependencies [485c79c]
  - @mcp-use/cli@4.1.12
  - @mcp-use/inspector@20.3.8

## 2.5.0-canary.8

### Patch Changes

- Updated dependencies [e7ff4a2]
  - @mcp-use/inspector@20.3.8-canary.1

## 2.5.0-canary.7

### Patch Changes

- 4740f9b: Replace the temporary `@mcp-use/ext-apps` package alias with the official `@modelcontextprotocol/ext-apps` 2.0.0 release. The upstream release includes the SDK v2 role-isolation work previously carried by the fork.
  - @mcp-use/cli@4.1.12-canary.3
  - @mcp-use/inspector@20.3.8-canary.0

## 2.5.0-canary.6

### Minor Changes

- f55671b: Show a public chat button on MCP landing pages when public chat is enabled.

## 2.4.4-canary.5

### Patch Changes

- 40af3ec: Fix proxied resources losing their `annotations` and `_meta`. `ResourceDefinition` carries both and the local registration path preserves them, but the proxy mount copied only `title`, `description` and `mimeType`, so composing an upstream server through `use()` stripped its client hints and extension metadata from `resources/list`.

## 2.4.4-canary.4

### Patch Changes

- Updated dependencies [b86bf80]
  - @mcp-use/cli@4.1.12-canary.3

## 2.4.4-canary.3

### Patch Changes

- Updated dependencies [d6614ff]
  - @mcp-use/cli@4.1.12-canary.2

## 2.4.4-canary.2

### Patch Changes

- Updated dependencies [290d7c4]
  - @mcp-use/cli@4.1.12-canary.1

## 2.4.4-canary.1

### Patch Changes

- 15843cf: Fix `createJwtVerifier` reporting a malformed `resource` option as an OAuth `invalid_token` error naming the token's resource claim. A configuration mistake at server startup now throws a `TypeError`, matching `oauthCustomProvider` and the other provider URL options.

## 2.4.4-canary.0

### Patch Changes

- @mcp-use/cli@4.1.12-canary.0
- @mcp-use/inspector@20.3.8-canary.0

## 2.4.3

### Patch Changes

- Updated dependencies [73aecd4]
  - @mcp-use/cli@4.1.11
  - @mcp-use/inspector@20.3.7

## 2.4.3-canary.1

### Patch Changes

- @mcp-use/cli@4.1.11-canary.0
- @mcp-use/inspector@20.3.7-canary.1

## 2.4.3-canary.0

### Patch Changes

- Updated dependencies [bdeecac]
  - @mcp-use/cli@4.1.11-canary.0
  - @mcp-use/inspector@20.3.7-canary.0

## 2.4.2

### Patch Changes

- Updated dependencies [8c619f2]
  - @mcp-use/inspector@20.3.6

## 2.4.2-canary.0

### Patch Changes

- Updated dependencies [8c619f2]
  - @mcp-use/inspector@20.3.6-canary.0
  - @mcp-use/cli@4.1.10

## 2.4.1

### Patch Changes

- Updated dependencies [5e7e350]
  - @mcp-use/inspector@20.3.5
  - @mcp-use/cli@4.1.10

## 2.4.1-canary.1

### Patch Changes

- Updated dependencies [302af01]
  - @mcp-use/inspector@20.3.5-canary.1

## 2.4.1-canary.0

### Patch Changes

- @mcp-use/cli@4.1.10-canary.0
- @mcp-use/inspector@20.3.5-canary.0

## 2.4.0

### Minor Changes

- 32da345: Add `oauthConvexProvider` for authenticating MCP servers via a Convex OAuth Provider deployment. Exports from `mcp-use/oauth/convex`.

### Patch Changes

- Updated dependencies [32da345]
- Updated dependencies [32da345]
- Updated dependencies [32da345]
  - @mcp-use/inspector@20.3.4
  - @mcp-use/cli@4.1.9

## 2.4.0-canary.4

### Patch Changes

- Updated dependencies [7d7ab2a]
  - @mcp-use/inspector@20.3.4-canary.3

## 2.4.0-canary.3

### Patch Changes

- @mcp-use/cli@4.1.9-canary.0
- @mcp-use/inspector@20.3.4-canary.2

## 2.4.0-canary.2

### Minor Changes

- 05d1d28: Add `oauthConvexProvider` for authenticating MCP servers via a Convex OAuth Provider deployment. Exports from `mcp-use/oauth/convex`.

## 2.3.5-canary.1

### Patch Changes

- Updated dependencies [44b15ca]
  - @mcp-use/inspector@20.3.4-canary.1
  - @mcp-use/cli@4.1.9-canary.0

## 2.3.5-canary.0

### Patch Changes

- Updated dependencies [11534a3]
  - @mcp-use/inspector@20.3.4-canary.0

## 2.3.4

### Patch Changes

- 82772dc: Consolidate MCP request logging into one record and label colocated dev server and Inspector logs.
- Updated dependencies [82772dc]
- Updated dependencies [82772dc]
- Updated dependencies [82772dc]
  - @mcp-use/cli@4.1.8
  - @mcp-use/inspector@20.3.3

## 2.3.4-canary.3

### Patch Changes

- 0637059: Consolidate MCP request logging into one record and label colocated dev server and Inspector logs.
- Updated dependencies [0637059]
  - @mcp-use/cli@4.1.8-canary.2
  - @mcp-use/inspector@20.3.3-canary.2

## 2.3.4-canary.2

### Patch Changes

- Updated dependencies [eef6f8a]
  - @mcp-use/cli@4.1.8-canary.1

## 2.3.4-canary.1

### Patch Changes

- Updated dependencies [1be37ef]
  - @mcp-use/inspector@20.3.3-canary.1

## 2.3.4-canary.0

### Patch Changes

- @mcp-use/cli@4.1.8-canary.0
- @mcp-use/inspector@20.3.3-canary.0

## 2.3.3

### Patch Changes

- Updated dependencies [f2f4fdb]
- Updated dependencies [f2f4fdb]
  - @mcp-use/cli@4.1.7
  - @mcp-use/inspector@20.3.2

## 2.3.3-canary.2

### Patch Changes

- Updated dependencies [6ed2974]
  - @mcp-use/inspector@20.3.2-canary.1

## 2.3.3-canary.1

### Patch Changes

- Updated dependencies [874f3ad]
  - @mcp-use/cli@4.1.7-canary.1

## 2.3.3-canary.0

### Patch Changes

- @mcp-use/cli@4.1.7-canary.0
- @mcp-use/inspector@20.3.2-canary.0

## 2.3.2

### Patch Changes

- 1af9beb: fix(server): restore Claude resource domain hashing on `resources/read`

  v1.29.0 rewrote `_meta.ui.domain` to `<sha256(domain)[0..32]>.claudemcpcontent.com` for clients whose advertised name contains "claude"; 2.0.0 dropped that along with the v1 server package, so Claude got the authored `view.domain` verbatim and refused to render the view. The hash and the client match are byte-for-byte the v1 ones, so a server upgrading from v1 emits the same domain it did before. Every non-Claude client still gets the authored value verbatim, an already-hashed authored domain passes through unchanged, and `resources/list` is untouched — same as v1.

  Client identity comes from the per-request `_meta` envelope (`io.modelcontextprotocol/clientInfo`) on 2026-07-28-era traffic. Because 2025-era requests carry no per-request identity, HTTP requests fall back to a `User-Agent` containing `claude`; other legacy clients keep the verbatim domain.

- Updated dependencies [1af9beb]
  - @mcp-use/inspector@20.3.1
  - @mcp-use/cli@4.1.6

## 2.3.2-canary.2

### Patch Changes

- 86dbf35: fix(server): restore Claude resource domain hashing on `resources/read`

  v1.29.0 rewrote `_meta.ui.domain` to `<sha256(domain)[0..32]>.claudemcpcontent.com` for clients whose advertised name contains "claude"; 2.0.0 dropped that along with the v1 server package, so Claude got the authored `view.domain` verbatim and refused to render the view. The hash and the client match are byte-for-byte the v1 ones, so a server upgrading from v1 emits the same domain it did before. Every non-Claude client still gets the authored value verbatim, an already-hashed authored domain passes through unchanged, and `resources/list` is untouched — same as v1.

  Client identity comes from the per-request `_meta` envelope (`io.modelcontextprotocol/clientInfo`) on 2026-07-28-era traffic. Because 2025-era requests carry no per-request identity, HTTP requests fall back to a `User-Agent` containing `claude`; other legacy clients keep the verbatim domain.

## 2.3.2-canary.1

### Patch Changes

- Updated dependencies [6d04176]
  - @mcp-use/inspector@20.3.1-canary.1

## 2.3.2-canary.0

### Patch Changes

- @mcp-use/cli@4.1.6-canary.0
- @mcp-use/inspector@20.3.1-canary.0

## 2.3.1

### Patch Changes

- 0a510b1: fix(server): truncate the hero URL on the landing page instead of overflowing past the copy button

  On narrow (mobile) viewports the server URL is an unbreakable string that overflowed the pill-shaped box and reappeared beyond the copy button. The hero `.url-box` now truncates with an ellipsis (`overflow: hidden; text-overflow: ellipsis; white-space: nowrap`), keeping the full URL available via the copy button.

- Updated dependencies [99f76cc]
  - @mcp-use/inspector@20.3.0

## 2.3.1-canary.1

### Patch Changes

- Updated dependencies [419c8e4]
  - @mcp-use/inspector@20.3.0-canary.0

## 2.3.1-canary.0

### Patch Changes

- ddbacc1: fix(server): truncate the hero URL on the landing page instead of overflowing past the copy button

  On narrow (mobile) viewports the server URL is an unbreakable string that overflowed the pill-shaped box and reappeared beyond the copy button. The hero `.url-box` now truncates with an ellipsis (`overflow: hidden; text-overflow: ellipsis; white-space: nowrap`), keeping the full URL available via the copy button.

## 2.3.0

### Minor Changes

- d0107b3: Add `oauthScalekitProvider` for Scalekit MCP Auth. The verifier accepts environment-root and resource-scoped issuers, binds audience to the `res_…` resource id, and advertises DCR plus CIMD.

### Patch Changes

- Updated dependencies [d0107b3]
- Updated dependencies [d0107b3]
  - @mcp-use/inspector@20.2.5

## 2.3.0-canary.2

### Minor Changes

- 4899d80: Add `oauthScalekitProvider` for Scalekit MCP Auth. The verifier accepts environment-root and resource-scoped issuers, binds audience to the `res_…` resource id, and advertises DCR plus CIMD.

## 2.2.5-canary.1

### Patch Changes

- Updated dependencies [d79b9eb]
  - @mcp-use/inspector@20.2.5-canary.1

## 2.2.5-canary.0

### Patch Changes

- Updated dependencies [0833b32]
  - @mcp-use/inspector@20.2.5-canary.0

## 2.2.4

### Patch Changes

- @mcp-use/cli@4.1.5
- @mcp-use/inspector@20.2.4

## 2.2.4-canary.0

### Patch Changes

- @mcp-use/cli@4.1.5-canary.0
- @mcp-use/inspector@20.2.4-canary.0

## 2.2.3

### Patch Changes

- Updated dependencies [a7447ef]
  - @mcp-use/inspector@20.2.3

## 2.2.3-canary.0

### Patch Changes

- Updated dependencies [a8adb05]
  - @mcp-use/inspector@20.2.3-canary.0

## 2.2.2

### Patch Changes

- @mcp-use/cli@4.1.4
- @mcp-use/inspector@20.2.2

## 2.2.2-canary.0

### Patch Changes

- @mcp-use/cli@4.1.4-canary.0
- @mcp-use/inspector@20.2.2-canary.0

## 2.2.1

### Patch Changes

- Updated dependencies [aba4346]
  - @mcp-use/inspector@20.2.1
  - @mcp-use/cli@4.1.3

## 2.2.1-canary.1

### Patch Changes

- Updated dependencies [bd4b1f5]
  - @mcp-use/inspector@20.2.1-canary.1

## 2.2.1-canary.0

### Patch Changes

- @mcp-use/cli@4.1.3-canary.0
- @mcp-use/inspector@20.2.1-canary.0

## 2.2.0

### Minor Changes

- 4104309: Export `createJwtVerifier` and its `JwtVerifierOptions` and `VerifiedPayload` types from `mcp-use/oauth`, so a custom OAuth provider built with `oauthCustomProvider` can reuse the built-in JWT verification instead of reimplementing it.

### Patch Changes

- 4104309: Route Vite assets and HMR through the configured public MCP origin when the development server runs behind a remote sandbox or proxy.
- 4104309: Restore zero-config OAuth provider setup through the standardized `MCP_USE_OAUTH_*` environment variables while preserving explicit option overrides.
- 4104309: Pre-bundle the non-React MCP Apps view runtime dependencies so cold dev views finish mounting instead of entering a Vite full-reload loop before HMR can take over.
- 4104309: Ignore Vibe's managed dev-server log in Vite's file watcher so operational log writes do not trigger endless full reloads instead of view HMR.
- 4104309: Restore embedded MCP App rendering in Vibe and preserve React state during remote view HMR updates.
- 4104309: Pre-bundle Zod for dev views so the published MCP Apps starter does not enter a Vite full-reload loop while its protocol runtime initializes.
- Updated dependencies [4104309]
- Updated dependencies [4104309]
- Updated dependencies [4104309]
- Updated dependencies [4104309]
- Updated dependencies [4104309]
- Updated dependencies [4104309]
- Updated dependencies [4104309]
- Updated dependencies [4104309]
  - @mcp-use/cli@4.1.2
  - @mcp-use/inspector@20.2.0

## 2.2.0-canary.10

### Minor Changes

- a175e1e: Export `createJwtVerifier` and its `JwtVerifierOptions` and `VerifiedPayload` types from `mcp-use/oauth`, so a custom OAuth provider built with `oauthCustomProvider` can reuse the built-in JWT verification instead of reimplementing it.

## 2.1.2-canary.9

### Patch Changes

- Updated dependencies [7398543]
  - @mcp-use/inspector@20.2.0-canary.4

## 2.1.2-canary.8

### Patch Changes

- Updated dependencies [b55d902]
  - @mcp-use/inspector@20.1.2-canary.3

## 2.1.2-canary.7

### Patch Changes

- Updated dependencies [1a277b1]
  - @mcp-use/inspector@20.1.2-canary.2
  - @mcp-use/cli@4.1.2-canary.5

## 2.1.2-canary.6

### Patch Changes

- @mcp-use/cli@4.1.2-canary.4
- @mcp-use/inspector@20.1.2-canary.1

## 2.1.2-canary.5

### Patch Changes

- dc33ff5: Restore zero-config OAuth provider setup through the standardized `MCP_USE_OAUTH_*` environment variables while preserving explicit option overrides.

## 2.1.2-canary.4

### Patch Changes

- 6ec7f98: Ignore Vibe's managed dev-server log in Vite's file watcher so operational log writes do not trigger endless full reloads instead of view HMR.
- Updated dependencies [6ec7f98]
  - @mcp-use/cli@4.1.2-canary.4

## 2.1.2-canary.3

### Patch Changes

- 8c731fe: Pre-bundle Zod for dev views so the published MCP Apps starter does not enter a Vite full-reload loop while its protocol runtime initializes.
- Updated dependencies [8c731fe]
  - @mcp-use/cli@4.1.2-canary.3

## 2.1.2-canary.2

### Patch Changes

- a0782ad: Pre-bundle the non-React MCP Apps view runtime dependencies so cold dev views finish mounting instead of entering a Vite full-reload loop before HMR can take over.
- Updated dependencies [a0782ad]
  - @mcp-use/cli@4.1.2-canary.2

## 2.1.2-canary.1

### Patch Changes

- 0ecca60: Route Vite assets and HMR through the configured public MCP origin when the development server runs behind a remote sandbox or proxy.
- Updated dependencies [0ecca60]
  - @mcp-use/cli@4.1.2-canary.1

## 2.1.2-canary.0

### Patch Changes

- a8de03d: Restore embedded MCP App rendering in Vibe and preserve React state during remote view HMR updates.
- Updated dependencies [a8de03d]
  - @mcp-use/cli@4.1.2-canary.0
  - @mcp-use/inspector@20.1.2-canary.0

## 2.1.1

### Patch Changes

- e17cd7b: Detect mixed-auth MCP servers without blocking anonymous connections, expose optional authentication in React, the CLI, and the Inspector, resume protected operations through the official SDK OAuth flow, and preserve multiple Set-Cookie headers through the Node bridge for colocated OAuth servers.
- e17cd7b: Recover mixed-auth metadata discovery after transient failures, preserve ready React connections when optional token projection fails, report authenticated state after challenged OAuth, correct CLI login recovery, suppress failure results for user-cancelled Inspector tools, and keep the mixed-OAuth example's authorization guard aligned with MCP JSON parsing.
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
- Updated dependencies [e17cd7b]
  - @mcp-use/inspector@20.1.1
  - @mcp-use/cli@4.1.1

## 2.1.1-canary.3

### Patch Changes

- Updated dependencies [e05cf0d]
  - @mcp-use/inspector@20.1.1-canary.3
  - @mcp-use/cli@4.1.1-canary.1

## 2.1.1-canary.2

### Patch Changes

- Updated dependencies [e7ca969]
  - @mcp-use/inspector@20.1.1-canary.2
  - @mcp-use/cli@4.1.1-canary.1

## 2.1.1-canary.1

### Patch Changes

- Updated dependencies [c5262c9]
  - @mcp-use/inspector@20.1.1-canary.1
  - @mcp-use/cli@4.1.1-canary.1

## 2.1.1-canary.0

### Patch Changes

- 1c3e40b: Detect mixed-auth MCP servers without blocking anonymous connections, expose optional authentication in React, the CLI, and the Inspector, resume protected operations through the official SDK OAuth flow, and preserve multiple Set-Cookie headers through the Node bridge for colocated OAuth servers.
- Updated dependencies [1c3e40b]
  - @mcp-use/cli@4.1.1-canary.0
  - @mcp-use/inspector@20.1.1-canary.0

## 2.1.0

### Minor Changes

- 6911124: Add experimental server authoring support for Skills over MCP with automatic
  `skills/` discovery, explicit disable and directory configuration, SEP-2640
  resource methods, development reloads, and build-time embedding.

### Patch Changes

- 546d349: Fix MCP v2 server responses by preserving tool JSON Schema dialects and accepting input-required prompt results.
- e0ac78e: Move the CLI implementation and its tests into `@mcp-use/cli` while preserving the existing `mcp-use` command and server API.
- 668a312: Publish the authenticated WebSocket tunnel client as a standalone package and
  bundle the same implementation into `mcp-use dev/start --tunnel`. This removes
  native tunnel binaries and adds bounded HTTP, streaming, MCP JSON-RPC, and
  public WebSocket forwarding without adding a runtime dependency to `mcp-use`.
- 12bf15e: Fix Turbopack builds for Next.js servers using Skills over MCP.
- c94028c: Make `mcp-use dev` reconcile server and V2 view changes as coherent project generations. Reload candidates now use immutable view snapshots, and stale candidates cannot replace the active handler, publish catalog changes, or report superseded failures.
- 52f535c: Allow modern MCP connections to remain ready when the server omits optional identity metadata. Direct proxy connections now report a clear error when an anonymous upstream cannot provide a namespace.
- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

- Updated dependencies [fd0236f]
- Updated dependencies [e0ac78e]
- Updated dependencies [4574f32]
- Updated dependencies [668a312]
- Updated dependencies [06ec118]
- Updated dependencies [42fe287]
- Updated dependencies [c94028c]
- Updated dependencies [792e8eb]
- Updated dependencies [173b2d5]
- Updated dependencies [281b63a]
- Updated dependencies [6911124]
- Updated dependencies [1f7df2a]
- Updated dependencies [6985d78]
- Updated dependencies [2daf9c9]
- Updated dependencies [e41076f]
  - @mcp-use/inspector@20.1.0
  - @mcp-use/cli@4.1.0

## 2.1.0-canary.10

### Patch Changes

- Updated dependencies [42fe287]
  - @mcp-use/cli@4.1.0-canary.8

## 2.1.0-canary.9

### Patch Changes

- Updated dependencies [1f7df2a]
  - @mcp-use/cli@4.1.0-canary.7
  - @mcp-use/inspector@20.1.0-canary.9

## 2.1.0-canary.8

### Patch Changes

- Updated dependencies [173b2d5]
  - @mcp-use/inspector@20.1.0-canary.8

## 2.1.0-canary.7

### Minor Changes

- 6911124: Add experimental server authoring support for Skills over MCP with automatic
  `skills/` discovery, explicit disable and directory configuration, SEP-2640
  resource methods, development reloads, and build-time embedding.

### Patch Changes

- 546d349: Fix MCP v2 server responses by preserving tool JSON Schema dialects and accepting input-required prompt results.
- e0ac78e: Move the CLI implementation and its tests into `@mcp-use/cli` while preserving the existing `mcp-use` command and server API.
- 668a312: Publish the authenticated WebSocket tunnel client as a standalone package and
  bundle the same implementation into `mcp-use dev/start --tunnel`. This removes
  native tunnel binaries and adds bounded HTTP, streaming, MCP JSON-RPC, and
  public WebSocket forwarding without adding a runtime dependency to `mcp-use`.
- 12bf15e: Fix Turbopack builds for Next.js servers using Skills over MCP.
- c94028c: Make `mcp-use dev` reconcile server and V2 view changes as coherent project generations. Reload candidates now use immutable view snapshots, and stale candidates cannot replace the active handler, publish catalog changes, or report superseded failures.
- 52f535c: Allow modern MCP connections to remain ready when the server omits optional identity metadata. Direct proxy connections now report a clear error when an anonymous upstream cannot provide a namespace.
- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

- Updated dependencies [fd0236f]
- Updated dependencies [e0ac78e]
- Updated dependencies [4574f32]
- Updated dependencies [668a312]
- Updated dependencies [06ec118]
- Updated dependencies [c94028c]
- Updated dependencies [792e8eb]
- Updated dependencies [281b63a]
- Updated dependencies [6911124]
- Updated dependencies [6985d78]
- Updated dependencies [2daf9c9]
- Updated dependencies [e41076f]
  - @mcp-use/inspector@20.1.0-canary.7
  - @mcp-use/cli@4.1.0-canary.6

## 3.0.0-canary.11

### Patch Changes

- 12bf15e: Fix Turbopack builds for Next.js servers using Skills over MCP.
  - @mcp-use/inspector@21.0.0-canary.11

## 3.0.0-canary.10

### Patch Changes

- Updated dependencies [e41076f]
  - @mcp-use/cli@5.0.0-canary.7
  - @mcp-use/inspector@21.0.0-canary.10

## 3.0.0-canary.9

### Patch Changes

- Updated dependencies [792e8eb]
  - @mcp-use/inspector@21.0.0-canary.9
  - @mcp-use/cli@5.0.0-canary.6

## 3.0.0-canary.8

### Patch Changes

- Updated dependencies [fd0236f]
  - @mcp-use/inspector@21.0.0-canary.8

## 3.0.0-canary.7

### Minor Changes

- 6911124: Add experimental server authoring support for Skills over MCP with automatic
  `skills/` discovery, explicit disable and directory configuration, SEP-2640
  resource methods, development reloads, and build-time embedding.

### Patch Changes

- Updated dependencies [819ef5b]
- Updated dependencies [6911124]
- Updated dependencies [2daf9c9]
  - @mcp-use/client@2.1.0-canary.3
  - @mcp-use/cli@5.0.0-canary.6
  - @mcp-use/inspector@21.0.0-canary.7

## 2.0.5-canary.6

### Patch Changes

- Updated dependencies [4574f32]
  - @mcp-use/inspector@20.0.5-canary.6

## 2.0.5-canary.5

### Patch Changes

- Updated dependencies [06ec118]
  - @mcp-use/cli@4.0.2-canary.5
  - @mcp-use/inspector@20.0.5-canary.5

## 2.0.5-canary.4

### Patch Changes

- c94028c: Make `mcp-use dev` reconcile server and V2 view changes as coherent project generations. Reload candidates now use immutable view snapshots, and stale candidates cannot replace the active handler, publish catalog changes, or report superseded failures.
- Updated dependencies [c94028c]
  - @mcp-use/cli@4.0.2-canary.4
  - @mcp-use/inspector@20.0.5-canary.4

## 2.0.5-canary.3

### Patch Changes

- 668a312: Publish the authenticated WebSocket tunnel client as a standalone package and
  bundle the same implementation into `mcp-use dev/start --tunnel`. This removes
  native tunnel binaries and adds bounded HTTP, streaming, MCP JSON-RPC, and
  public WebSocket forwarding without adding a runtime dependency to `mcp-use`.
- Updated dependencies [668a312]
  - @mcp-use/cli@4.0.2-canary.3
  - @mcp-use/inspector@20.0.5-canary.3

## 2.0.5-canary.2

### Patch Changes

- e0ac78e: Move the CLI implementation and its tests into `@mcp-use/cli` while preserving the existing `mcp-use` command and server API.
- Updated dependencies [e0ac78e]
  - @mcp-use/cli@4.0.2-canary.2
  - @mcp-use/inspector@20.0.5-canary.2

## 2.0.5-canary.1

### Patch Changes

- 6985d78: chore: clear unused TypeScript export surface flagged by knip

  Trim internal barrels, drop dead stubs and duplicate re-exports, and un-export file-local helpers so knip reports a clean export graph without changing published package entry APIs.

- Updated dependencies [6985d78]
  - @mcp-use/inspector@20.0.5-canary.1

## 2.0.5-canary.0

### Patch Changes

- Restore the canary release baseline after the stable 2.0.4 hotfix train.
- Updated dependencies
  - @mcp-use/inspector@20.0.5-canary.0
  - @mcp-use/cli@4.0.2-canary.1

## 2.0.2-canary.1

### Patch Changes

- Updated dependencies [281b63a]
  - @mcp-use/inspector@20.0.2-canary.1

## 2.0.2-canary.0

### Patch Changes

- 546d349: Fix MCP v2 server responses by preserving tool JSON Schema dialects and accepting input-required prompt results.
- 52f535c: Allow modern MCP connections to remain ready when the server omits optional identity metadata. Direct proxy connections now report a clear error when an anonymous upstream cannot provide a namespace.
- Updated dependencies [52f535c]
  - @mcp-use/client@2.0.2-canary.0
  - @mcp-use/inspector@20.0.2-canary.0
  - @mcp-use/cli@4.0.2-canary.0

## 2.0.1

### Patch Changes

- 33e30cb: Update runtime and bundled dependencies to patched stable releases and tighten transitive dependency resolutions. The Better Auth example remains on its stable 1.6.x provider with its single-audience mitigation.
- 33e30cb: Print the mounted Inspector URL on `mcp-use start --with-inspector`, which previously said nothing at all about the Inspector it had just mounted. Plain `mcp-use start` is unchanged and stays silent.
- 33e30cb: Print `[mcp-use] no type errors (<duration>ms)` when `mcp-use typecheck` passes. `tsc --noEmit` writes nothing on a clean project, so the command used to exit `0` with no output at all, which was indistinguishable from a hang or a silent failure. Failing runs are unchanged and still show only the compiler's own diagnostics.
- Updated dependencies [33e30cb]
- Updated dependencies [33e30cb]
- Updated dependencies [33e30cb]
  - @mcp-use/inspector@20.0.1
  - @mcp-use/cli@4.0.1

## 2.0.1-canary.5

### Patch Changes

- d54e195: Update runtime and bundled dependencies to patched stable releases and tighten transitive dependency resolutions. The Better Auth example remains on its stable 1.6.x provider with its single-audience mitigation.
- Updated dependencies [d54e195]
  - @mcp-use/inspector@20.0.1-canary.5

## 2.0.1-canary.4

### Patch Changes

- Updated dependencies [355dea7]
  - @mcp-use/inspector@20.0.1-canary.4

## 2.0.1-canary.3

### Patch Changes

- Updated dependencies [4ea75fd]
  - @mcp-use/client@2.0.1-canary.0
  - @mcp-use/cli@4.0.1-canary.2
  - @mcp-use/inspector@20.0.1-canary.3

## 2.0.1-canary.2

### Patch Changes

- Updated dependencies [b4abd43]
  - @mcp-use/cli@4.0.1-canary.1
  - @mcp-use/inspector@20.0.1-canary.2

## 2.0.1-canary.1

### Patch Changes

- f1ed431: Print the mounted Inspector URL on `mcp-use start --with-inspector`, which previously said nothing at all about the Inspector it had just mounted. Plain `mcp-use start` is unchanged and stays silent.
  - @mcp-use/inspector@20.0.1-canary.1

## 2.0.1-canary.0

### Patch Changes

- 4c1dd8d: Print `[mcp-use] no type errors (<duration>ms)` when `mcp-use typecheck` passes. `tsc --noEmit` writes nothing on a clean project, so the command used to exit `0` with no output at all, which was indistinguishable from a hang or a silent failure. Failing runs are unchanged and still show only the compiler's own diagnostics.
  - @mcp-use/inspector@20.0.1-canary.0
  - @mcp-use/cli@4.0.1-canary.0

## 2.0.4

### Patch Changes

- Use stable absolute URLs for README images and repository links so npm renders the published package documentation correctly.
- Updated dependencies
  - @mcp-use/inspector@20.0.4

## 2.0.3

### Patch Changes

- Publish a package-root README that npm can record reliably, and verify it stays synchronized with the repository README before packing.
- Updated dependencies
  - @mcp-use/inspector@20.0.3

## 2.0.2

### Patch Changes

- Prepare the package README before publication so npm records and displays the stable documentation metadata.
- Updated dependencies
  - @mcp-use/inspector@20.0.2

## 2.0.1

### Patch Changes

- Include the current repository README in the published `mcp-use` package so npm displays the stable documentation.
- Updated dependencies
  - @mcp-use/inspector@20.0.1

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

- 399fc40: Remove the imperative `modelContext.set()`, `modelContext.remove()`, and
  `modelContext.clear()` React exports. Describe model-visible UI with the
  declarative `<ModelContext>` component so annotations follow React state,
  nesting, and component lifecycle.

### Minor Changes

- eabae55: Add the v2 `oauthBetterAuthProvider({ authURL })` resource-server adapter and a
  credential-free Hono example using Better Auth anonymous sign-in with stateless
  cookie sessions.
- fa57403: Add v2 server branding with official MCP `icons` and `websiteUrl` identity metadata, automatic favicon selection, and fetch-native local, data URL, and remote favicon handling.
- 4f11e03: Revamp the production view build pipeline and deployment env surface.
  - **`mcp-use build`** emits hashed view assets on disk (`kind: "external"`) instead of inlining JS/CSS into the manifest; production serves bundles from `${basePath}/_mcp-use/views/<name>/`.
  - Add **`--with-inspector`** so the build manifest records inspector availability for `mcp-use start` (no longer always `true`).
  - Support **`MCP_ASSETS_URL`** at build time (rewrite manifest asset paths to CDN URLs) and runtime (resolve view `publicBase` and asset hrefs separately from **`MCP_URL`** server origin).
  - Add global CSP env: **`CSP_URLS`** (all four MCP Apps categories) and **`CSP_*_DOMAINS`** per-category overrides, merged with author `view.csp` before MCP auto-append.
  - Bundle **`@modelcontextprotocol/client`** as a runtime dependency for the CLI.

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

- adebe07: Add `MCPServer.proxy()` for composing multiple upstream MCP servers through the
  optional `@mcp-use/client` v2 peer. HTTP upstreams are automatically namespaced
  and registered best-effort, authenticated connections use caller-managed bearer
  tokens or headers without browser OAuth, and ready `MCPConnection` instances can
  also be mounted with their negotiated server name as the namespace.
- 14ae280: Add a `useFiles()` React hook with the familiar v1 upload/download shape for ChatGPT file uploads and temporary download URLs. The isolated files channel feature-detects only the optional `window.openai.uploadFile` and `window.openai.getFileDownloadUrl` extensions and does not read or mutate widget state.
- e53c958: Add `mcp-use login --device-code <code>` for securely redeeming short-lived, pre-approved device codes in non-interactive onboarding flows.
- 20d8f85: Auto-install `@mcp-use/client` when `mcp-use client` or `mcp-use screenshot` needs it and the package is missing. Installs into the nearest project when a `package.json` exists; otherwise uses a global sandbox at `~/.mcp-use/client-sdk/`. Fixes `npx mcp-use client connect …` without a separate client install step.
- 192d193: Restore Hono as the server HTTP layer. Add typed custom routes and HTTP
  middleware directly on `MCPServer`, expose `server.fetch` as the single
  Web-standard serving boundary, and pass the active Hono context to MCP
  callbacks with `request` plus the deprecated `req` alias.

  Keep v1's `getHandler()` as a deprecated identity alias for `server.fetch`, but
  remove its duplicate lifecycle and configuration path. `getNodeHandler()` is
  not retained: Node's default path uses `server.listen()`, and custom Node
  servers use `toNodeHandler({ fetch: server.fetch })` from `mcp-use/node`.

- 786dbf6: Add `mcp-use build --inline` to embed each production view's bundled JavaScript and CSS directly in its MCP resource. External hashed view assets remain the default.
- 6737ecc: Add MCP operation middleware, observer events, optional CORS, and universal handler mounting on the fetch-native v2 server.
  - **`server.use('mcp:…')`** — intercept tool/resource/prompt calls and list operations with a `next()` chain; typed `ctx.params` for `tools/call`, `resources/read`, and `prompts/get`
  - **`server.on('mcp:…')` / `server.on('mcp:…:complete')`** — read-only observers for logging and metrics (throws do not fail the request)
  - **`ServerConfig.cors`** — optional CORS on MCP-owned routes (`getHandler()` / `listen()`); pair with `allowedOrigins` for browser clients
  - **`getHandler()`** — universal web handler (raw `Request` or Hono-style `{ req: { raw } }`); **`getNodeHandler()`** — internal Node `(req, res)` bridge for custom `http.Server` composition
  - Export middleware helpers and types (`composeMiddleware`, `matchesPattern`, `MiddlewareContext`, `FrameworkHandler`, `CorsOptions`, …)

- 7826695: Ship a Next.js drop-in adapter and harden sandbox view loading in the React client.

  **mcp-use**
  - Add `mcp-use/next` with `withMcpUse` and `createNextHandler` so MCP servers can mount inside Next.js App Router projects.
  - Teach `mcp-use dev` / `mcp-use build` to discover `--mcp-dir` / `--views-dir`, load Next-style `.env*` files, and shim Next server-only modules when building standalone from a Next host.
  - Add Next.js drop-in and standalone examples plus CI verification for the example suite.

  **@mcp-use/client**
  - Load blob sandboxes via `iframe.srcdoc` and delay blob URL revocation so React StrictMode remounts do not break view rendering.

- 389c7b8: Add `MCPServer.fromOpenAPI` to the v2 server, generating validated MCP tools and upstream HTTP request handlers from bundled OpenAPI documents, with a runnable National Weather Service example.
- c991412: Remove the `mcp-use skills` command from the CLI. Coding-agent skills remain
  available through the `create-mcp-use-app` setup flow.
- 23bba3b: Restore the v1-compatible `ctx.client.can()`, `capabilities()`, `info()`, `extension()`, and `user()` helpers using v2 request-scoped metadata. Client capabilities and implementation details come from the modern MCP envelope, while normalized OpenAI caller hints come from ordinary request `_meta`; no metadata is cached across requests or treated as authenticated identity.
- c8c4174: Restore `ctx.sendNotification(method, params?)` for custom notifications related to the active MCP request. The v1-compatible helper now delegates to the official v2 request notification primitive without reintroducing sessions or cross-request state.
- 4054510: Add typed static and callback completion providers for resource-template URI variables.
- 8259292: Add `mcp-use start --tunnel` for production builds. The command waits for the server to bind, tunnels the actual port, prints the public MCP URL, reuses saved tunnel state, and releases the tunnel during startup failure or graceful shutdown. It composes with `--host` and `--with-inspector` while keeping tunnel code out of ordinary production startup.
- 192d193: Require `useCallTool("name")` names to resolve to exported server `ToolRef`
  values once `mcp-env.d.ts` registers the server entry. Add
  `useDynamicTool<Args, Result>("name")` as the explicit escape hatch for tools
  registered from runtime data, loops, or OpenAPI documents.

  Add `mcp-use typecheck`, which refreshes the managed `mcp-env.d.ts` entry
  bridge and then invokes the project's local TypeScript compiler with
  `--noEmit`. New projects scaffold the declaration and use this command in
  their `typecheck` script.

- 6aa0857: Make MCP operation middleware type-safe by method. Exact patterns now correlate request params, `next()`, and return values; list middleware receives typed `Tool[]`, `Resource[]`, or `Prompt[]` arrays; and global `mcp:*` middleware preserves downstream results without exposing a cross-method replacement escape hatch. Category wildcards remain available for observer events. Observer events gain the same method-specific context and completion result types. Low-level typed entry adapters are available from the package root for advanced composition.
- 137a936: Add a temporary v1 drop-in compatibility entry for migrating existing servers to v2 without rewriting server code.

  **mcp-use**
  - Add deprecated `mcp-use/server` export backed by the native stateless v2 server, preserving common v1 tool, resource, template, prompt, OAuth, OpenAPI, and response-helper shapes.
  - Teach `mcp-use dev`, `build`, and `start` to detect the compatibility server, load legacy widget metadata, and prime views through the v2 manifest pipeline.
  - Add deprecated React compatibility exports under `mcp-use/react` for legacy widget hooks and components.
  - Document the migration bridge in `v2-MIGRATION.md` and `v2-DROP-IN-PLAN.md`.

  The compatibility entry is intentionally isolated from the native root bundle so v2 import paths keep their existing size budgets. It will be removed in mcp-use v3.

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

- 6827ab2: Resolve the current Inspector beta once per page load, then load the entry script, stylesheet, and lazy chunks from the same immutable release. This prevents mixed-version CDN 404s while keeping embedded inspectors on the latest beta.
- 8456b15: Keep `mcp-use/react` out of Vite's dependency bundle while explicitly optimizing its CommonJS React dependencies, and apply React deduplication at the dev server's final config layer. This makes dependency and view imports share one React dispatcher.
- c878835: Fix duplicated public assets in production builds and remove Scarf telemetry.

  **mcp-use**
  - Set `publicDir: false` on all Vite build steps so project `public/` is copied only to `.mcp-use/build/views/public/` (not duplicated at the build root or inside each view outDir).
  - Raise the view client build `chunkSizeWarningLimit` to reduce noisy warnings for large view bundles.

  **@mcp-use/client**
  - Remove Scarf download telemetry (`captureScarf`, beacon helpers, and related storage); PostHog remains the sole telemetry provider.

  **@mcp-use/inspector**
  - Drop inspector package-download Scarf tracking on init; update README and e2e docs to reflect PostHog-only telemetry.

- e451e20: Bundle the Vite and Tailwind build pipeline in the CLI so generated projects do not need build-tool dependencies.
- 34a5c81: Refine the MCP Apps starter display modes by removing its picture-in-picture exit control and moving the mcp-use badge to the top in fullscreen.

  Show a centered, CSS-only `Compiling...` indicator while a view's entry module loads, and remove it before rendering the app.

- 54567d5: Keep managed views on one deduplicated React runtime and configure Zod's supported jitless mode before view dependencies evaluate. This prevents invalid hook calls in development and removes the caught `eval` CSP violation without weakening the view sandbox policy.
- 4810321: Fix `mcp-use client` UX after auto-installing `@mcp-use/client`: the connect command now continues in the same run by importing the client SDK from the project install location instead of the npx cache. OAuth connect prompts before opening a browser in a TTY (`--open` / `--no-open` override). `mcp-use client --help` prints client-specific usage instead of the top-level command list.
- 44182d0: Replace date-based `mcp-use client --protocol` values with `auto`, `legacy`,
  and `modern`. The named modes select automatic negotiation, the legacy wire,
  or the stateless and sessionless modern wire without fallback.
- e802317: Remove saved client servers immediately without confirmation and reject unsupported `--yes` and `--json` flags.
- ac3d1eb: Harden browser launching, Inspector routes, and browser persistence. OAuth
  session values are encrypted at rest, secret connection fields are no longer
  persisted, Inspector assets and proxy/OAuth APIs are rate-limited, and CLI
  browser opening now validates HTTP(S) targets and uses shell-free launchers.
- 2ee60d0: Fix `mcp-use dev` port auto-find and Vite env deprecation warning.
  - Replace deprecated Vite `envFile: false` with `envDir: false` in dev/build/view CLI paths.
  - On localhost-class binds, treat a port as taken when loopback (`127.0.0.1` or `::1`) already accepts connections — restores CLI v1 behavior when another process owns `*:port` (e.g. Next.js on macOS dual-stack).

- 686a5e2: Declare the MCP logging capability so `ctx.sendLog()` can deliver request-scoped log notifications.
- ccbbc08: Expose `getPublicBaseUrl()` from `mcp-use/react` for resolving public scripts,
  stylesheets, WASM modules, and other static assets inside MCP App views.
- a7dd305: Reduce v2 Node server startup and request overhead with a conditioned,
  self-contained Node entry, buffered JSON response writes, and narrower
  JSON-RPC response guards. Preserve the Node-free edge entry, streaming
  responses, middleware behavior, and protocol validation.
- f06deff: Harden the v2 beta release train and package boundaries before GA.
  - Reject prerelease plans that would reuse or lag an npm beta version, and keep Inspector versioned with the exact `mcp-use` beta it supports.
  - Use the modern Langfuse LangChain adapter so the Agent's optional LangChain and observability peers resolve together.
  - Keep Inspector framework peers optional for standalone installs and refresh public v2 server and MCP Apps documentation.

- a4c9c35: Install the Vite and Tailwind build pipeline with the CLI while keeping generated project manifests free of build-tool dependencies.
- 9eb99e4: Allow tool-only servers to build and run without a views directory or React
  view component.

  `mcp-use build` and `mcp-use dev` now prime and validate an empty view registry,
  log when the views directory is not configured, and preserve the precise
  view-binding error when a tool references a view that does not exist.

- 69d5da9: Load the default Inspector UI from the npm `beta` dist-tag so Inspector beta fixes reach mcp-use beta users without waiting for another SDK release.
- 044962e: Forward the `MANUFACT_CHAT_URL` environment variable to the embedded Inspector. Previously only the standalone `@mcp-use/inspector` CLI read it, so `mcp-use start --with-inspector` (and `mcp-use dev`) served the Inspector without `window.__MANUFACT_CHAT_URL__`, leaving the hosted chat endpoint unconfigured at runtime. Both embedded mounts now pass it through to `mountInspector`, matching the standalone behavior.
- eedeb4f: Restore complete Inspector relay support for MCP transport and OAuth discovery, registration, and token exchange. Keep confidential dynamic-client secrets in the server-side BFF, recover stale per-server browser OAuth and connection storage safely, isolate callback exchange from background reconnects, and tolerate unsupported optional inventory methods.

  Improve Inspector diagnostics and connection-list behavior with inline error details, a localhost recovery command for hosted callback rejections, newest-first servers, bottom scroll spacing, reliable favicon loading, and versioned revalidated standalone assets.

  Make the Inspector project-pinned local development tooling. Generated projects install `@mcp-use/inspector` as a dev dependency, and `mcp-use dev` dynamically calls its framework-neutral `mountInspector()` on the existing listener. The installed package now owns the only MCP/OAuth proxy and serves its `dist/app` browser bundle locally with no remote application fallback; production handlers no longer expose an Inspector shell or duplicate proxy implementation.

- a3d8591: Make Inspector connection modes authoritative for MCP proxy routing. Auto mode now attempts a direct browser connection before falling back to the configured CORS proxy, Direct mode never uses or falls back to the proxy, and Proxy mode uses it immediately. Clear stale proxy settings when an existing Inspector connection changes modes, keep the server's built-in Inspector on direct origin-level OAuth metadata discovery when no proxy backend is mounted, bypass the browser HTTP cache for OAuth metadata so Origin-specific CORS responses cannot be reused across Inspector origins, make the server-tile Authenticate action clear stored OAuth discovery before starting a fresh flow, and discard authorization-server-generated client secrets from public browser DCR results instead of persisting them.
- b4c192e: Enable localhost managed inspector chat via browser MCPAgent and the cloud LLM proxy. Anonymous users must sign in; authenticated usage draws from Autumn `llm_tokens` credits.
- c6043e4: Replace the packaged native TCP tunnel client with the hosted WebSocket relay used by `mcp-use dev --tunnel` and `mcp-use start --tunnel`.

  This removes the native tunnel binary and its runtime dependencies while preserving named tunnel reuse, Inspector access, MCP App props, and Vite HMR through the public tunnel. Relay keepalives and same-reservation reattachment keep tunnel URLs stable across transient disconnects and Worker deployments without consuming the tunnel creation quota.

- a3edf35: Provide Vite client types through `mcp-use` so generated projects can import CSS, SVG, and other supported assets without maintaining custom declarations or depending directly on Vite.
- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- 4b9e621: improve cli ux
- c1c6c2b: Publish the optimized standalone Inspector and CLI packaging: ordinary mcp-use installs avoid the Inspector UI dependency graph, while Inspector, client tooling, and production opt-ins remain available on demand.
- a0501f8: Track anonymous, content-free adoption of public React hooks inside MCP Views.
- 066f449: Report the published package version in anonymous SDK usage metrics by rebuilding
  prerelease artifacts after package versioning and before publication.
- 95d286e: Replace the transitive `pkg.pr.new` MCP v2 preview dependencies with registry-published SDK beta packages and the temporary npm build of ext-apps PR #720.
- 1dd88c2: Ship the self-contained, Node-optimized runtime entry with package-size
  verification calibrated for the additional Node bundle and coverage that
  prevents undeclared runtime dependencies from escaping the bundle.
- 67b4a27: Remove the temporary v1 compatibility layer from the v2 beta:
  - Remove the `mcp-use/server` export and legacy v1 server facade.
  - Remove legacy `resources/<name>/widget.tsx` discovery and React widget adapters.
  - Keep the v2 package, CLI, docs, and examples focused on the native `mcp-use` API.

- ef8187a: Make telemetry safe for edge and restricted runtimes, preserve View assets across portable `server.fetch` deployments, and fix buffered JSON replies on Bun.
- 6a647f9: Add scoped `--help` and `-h` pages for every `mcp-use client` command family and leaf without loading saved connections or the client SDK.
- ae9065a: Keep provider-specific JWT audiences separate from the canonical MCP resource. Restore Supabase's `authenticated` audience and Clerk's optional audience/issuer-bound token verification while continuing to reject mismatched explicit resource claims.
- d9c2023: Skip `dev/info` tunnel probes unless `mcp-use dev` injects `window.__MCP_DEV_CLI__`.

  **@mcp-use/inspector**
  - Gate tunnel metadata probes on `window.__MCP_DEV_CLI__ === true` instead of treating a missing `__MCP_INSPECTOR_MODE__` as non-standalone.

  **mcp-use**
  - Set `MCP_USE_DEV_CLI` in the dev CLI and inject `window.__MCP_DEV_CLI__ = true` into the inspector CDN shell so embedded dev sessions still sync tunnel state.

- f3ec4c5: Update the official MCP split SDK dependencies and the temporary ext-apps PR #720 build to stable 2.0.0 releases.
- 0d9dd27: Strip draft-07 `$schema` from tool `inputSchema` and `outputSchema` in `tools/list` responses. The v1 SDK stamps `http://json-schema.org/draft-07/schema#`, which v2 MCP clients reject when compiling output schemas; omitting `$schema` is accepted by both v1 and v2 clients (issue #1839).
- 1a9b6fb: Correct framework and standalone CLI version reporting, and harden the packaged edge, start, dependency, and clean-install boundaries.
- 5d70398: Add anonymous v2 server usage metrics for server composition, feature adoption,
  client protocol capabilities, and sampled operation outcomes. Persist a random
  per-server identity in the project's gitignored `.mcp-use/usage.json` when
  storage is available, while retaining runtime-scoped correlation and privacy
  safeguards.
- 50df3a1: Refresh scaffold and example dependency pins: TypeScript `^7.0.2` (stable, replaces `7.0.1-rc`) and React `^19.2.7`.
- fe4d3b2: Enable MCP view JS code splitting and polish inspector boot UX.

  **mcp-use**
  - Enable rolldown code splitting for per-view client builds (`chunkFileNames` alongside the entry chunk) for external assets and split chunks.
  - Paint a centered boot spinner in the managed inspector shell while the CDN bundle downloads.

  **@mcp-use/inspector**
  - Match the boot spinner placeholder in the CDN inspector shell.
  - Add top margin to tool error banners in the result panel.

  **create-mcp-use-app**
  - Fix scaffold README inspector links to `${basePath}/inspector` (`/mcp/inspector` by default).
  - Align the mcp-apps `mcp-env.d.ts` template comment with the auto-generated shim.

- Updated dependencies [6827ab2]
- Updated dependencies [8456b15]
- Updated dependencies [c878835]
- Updated dependencies [3aca19c]
- Updated dependencies [e451e20]
- Updated dependencies [24d2024]
- Updated dependencies [54567d5]
- Updated dependencies [e53c958]
- Updated dependencies [a9ba017]
- Updated dependencies [ac3d1eb]
- Updated dependencies [fa40e85]
- Updated dependencies [b7ce16f]
- Updated dependencies [f06deff]
- Updated dependencies [b5151b5]
- Updated dependencies [a4c9c35]
- Updated dependencies [9eb99e4]
- Updated dependencies [c4ac07a]
- Updated dependencies [eedeb4f]
- Updated dependencies [e497782]
- Updated dependencies [a3d8591]
- Updated dependencies [af09aee]
- Updated dependencies [c7accd6]
- Updated dependencies [b4c192e]
- Updated dependencies [a3edf35]
- Updated dependencies [b47e268]
- Updated dependencies [1579839]
- Updated dependencies [4b9e621]
- Updated dependencies [c1c6c2b]
- Updated dependencies [c991412]
- Updated dependencies [d9c2023]
- Updated dependencies [042a082]
- Updated dependencies [8259292]
- Updated dependencies [da86879]
- Updated dependencies [3294086]
- Updated dependencies [192d193]
- Updated dependencies [be2dd8e]
- Updated dependencies [1a9b6fb]
- Updated dependencies [50df3a1]
- Updated dependencies [fe4d3b2]
- Updated dependencies [f259641]
  - @mcp-use/inspector@20.0.0
  - @mcp-use/cli@4.0.0

## 2.0.0-beta.68

### Patch Changes

- f06deff: Harden the v2 beta release train and package boundaries before GA.
  - Reject prerelease plans that would reuse or lag an npm beta version, and keep Inspector versioned with the exact `mcp-use` beta it supports.
  - Use the modern Langfuse LangChain adapter so the Agent's optional LangChain and observability peers resolve together.
  - Keep Inspector framework peers optional for standalone installs and refresh public v2 server and MCP Apps documentation.

- Updated dependencies [f06deff]
  - @mcp-use/inspector@20.0.0-beta.60

## 2.0.0-beta.67

### Patch Changes

- c6043e4: Replace the packaged native TCP tunnel client with the hosted WebSocket relay used by `mcp-use dev --tunnel` and `mcp-use start --tunnel`.

  This removes the native tunnel binary and its runtime dependencies while preserving named tunnel reuse, Inspector access, MCP App props, and Vite HMR through the public tunnel. Relay keepalives and same-reservation reattachment keep tunnel URLs stable across transient disconnects and Worker deployments without consuming the tunnel creation quota.
  - @mcp-use/inspector@20.0.0-beta.59

## 2.0.0-beta.66

### Patch Changes

- ccbbc08: Expose `getPublicBaseUrl()` from `mcp-use/react` for resolving public scripts,
  stylesheets, WASM modules, and other static assets inside MCP App views.
  - @mcp-use/inspector@20.0.0-beta.58

## 2.0.0-beta.65

### Patch Changes

- 67b4a27: Remove the temporary v1 compatibility layer from the v2 beta:
  - Remove the `mcp-use/server` export and legacy v1 server facade.
  - Remove legacy `resources/<name>/widget.tsx` discovery and React widget adapters.
  - Keep the v2 package, CLI, docs, and examples focused on the native `mcp-use` API.
  - @mcp-use/inspector@20.0.0-beta.57

## 2.0.0-beta.64

### Patch Changes

- f3ec4c5: Update the official MCP split SDK dependencies and the temporary ext-apps PR #720 build to stable 2.0.0 releases.
  - @mcp-use/inspector@20.0.0-beta.56

## 2.0.0-beta.63

### Patch Changes

- Updated dependencies [c4ac07a]
  - @mcp-use/inspector@20.0.0-beta.55

## 2.0.0-beta.62

### Major Changes

- 399fc40: Remove the imperative `modelContext.set()`, `modelContext.remove()`, and
  `modelContext.clear()` React exports. Describe model-visible UI with the
  declarative `<ModelContext>` component so annotations follow React state,
  nesting, and component lifecycle.

### Patch Changes

- @mcp-use/inspector@20.0.0-beta.54

## 2.0.0-beta.61

### Patch Changes

- ef8187a: Make telemetry safe for edge and restricted runtimes, preserve View assets across portable `server.fetch` deployments, and fix buffered JSON replies on Bun.
  - @mcp-use/inspector@20.0.0-beta.53

## 2.0.0-beta.60

### Patch Changes

- 4b9e621: improve cli ux
- Updated dependencies [4b9e621]
  - @mcp-use/cli@4.0.0-beta.15
  - @mcp-use/inspector@20.0.0-beta.52

## 2.0.0-beta.59

### Patch Changes

- 34a5c81: Refine the MCP Apps starter display modes by removing its picture-in-picture exit control and moving the mcp-use badge to the top in fullscreen.

  Show a centered, CSS-only `Compiling...` indicator while a view's entry module loads, and remove it before rendering the app.
  - @mcp-use/inspector@20.0.0-beta.51

## 2.0.0-beta.58

### Patch Changes

- 8456b15: Keep `mcp-use/react` out of Vite's dependency bundle while explicitly optimizing its CommonJS React dependencies, and apply React deduplication at the dev server's final config layer. This makes dependency and view imports share one React dispatcher.
- Updated dependencies [8456b15]
  - @mcp-use/cli@4.0.0-beta.14
  - @mcp-use/inspector@20.0.0-beta.50

## 2.0.0-beta.57

### Patch Changes

- 54567d5: Keep managed views on one deduplicated React runtime and configure Zod's supported jitless mode before view dependencies evaluate. This prevents invalid hook calls in development and removes the caught `eval` CSP violation without weakening the view sandbox policy.
- Updated dependencies [54567d5]
  - @mcp-use/cli@4.0.0-beta.13
  - @mcp-use/inspector@20.0.0-beta.49

## 2.0.0-beta.56

### Patch Changes

- Updated dependencies [be2dd8e]
  - @mcp-use/inspector@20.0.0-beta.48

## 2.0.0-beta.55

### Patch Changes

- 1dd88c2: Ship the self-contained, Node-optimized runtime entry with package-size
  verification calibrated for the additional Node bundle and coverage that
  prevents undeclared runtime dependencies from escaping the bundle.
  - @mcp-use/inspector@20.0.0-beta.47

## 2.0.0-beta.54

### Patch Changes

- a7dd305: Reduce v2 Node server startup and request overhead with a conditioned,
  self-contained Node entry, buffered JSON response writes, and narrower
  JSON-RPC response guards. Preserve the Node-free edge entry, streaming
  responses, middleware behavior, and protocol validation.
- ae9065a: Keep provider-specific JWT audiences separate from the canonical MCP resource. Restore Supabase's `authenticated` audience and Clerk's optional audience/issuer-bound token verification while continuing to reject mismatched explicit resource claims.
  - @mcp-use/inspector@20.0.0-beta.46

## 2.0.0-beta.53

### Patch Changes

- Updated dependencies [af09aee]
  - @mcp-use/inspector@20.0.0-beta.45

## 2.0.0-beta.52

### Patch Changes

- 6a647f9: Add scoped `--help` and `-h` pages for every `mcp-use client` command family and leaf without loading saved connections or the client SDK.
  - @mcp-use/inspector@20.0.0-beta.44

## 2.0.0-beta.51

### Patch Changes

- Updated dependencies [da86879]
  - @mcp-use/inspector@20.0.0-beta.43

## 2.0.0-beta.50

### Patch Changes

- 44182d0: Replace date-based `mcp-use client --protocol` values with `auto`, `legacy`,
  and `modern`. The named modes select automatic negotiation, the legacy wire,
  or the stateless and sessionless modern wire without fallback.
  - @mcp-use/inspector@20.0.0-beta.42

## 2.0.0-beta.49

### Patch Changes

- 9eb99e4: Allow tool-only servers to build and run without a views directory or React
  view component.

  `mcp-use build` and `mcp-use dev` now prime and validate an empty view registry,
  log when the views directory is not configured, and preserve the precise
  view-binding error when a tool references a view that does not exist.

- Updated dependencies [9eb99e4]
  - @mcp-use/cli@4.0.0-beta.12
  - @mcp-use/inspector@20.0.0-beta.41

## 2.0.0-beta.48

### Patch Changes

- e802317: Remove saved client servers immediately without confirmation and reject unsupported `--yes` and `--json` flags.
  - @mcp-use/inspector@20.0.0-beta.40

## 2.0.0-beta.47

### Minor Changes

- 137a936: Add a temporary v1 drop-in compatibility entry for migrating existing servers to v2 without rewriting server code.

  **mcp-use**
  - Add deprecated `mcp-use/server` export backed by the native stateless v2 server, preserving common v1 tool, resource, template, prompt, OAuth, OpenAPI, and response-helper shapes.
  - Teach `mcp-use dev`, `build`, and `start` to detect the compatibility server, load legacy widget metadata, and prime views through the v2 manifest pipeline.
  - Add deprecated React compatibility exports under `mcp-use/react` for legacy widget hooks and components.
  - Document the migration bridge in `v2-MIGRATION.md` and `v2-DROP-IN-PLAN.md`.

  The compatibility entry is intentionally isolated from the native root bundle so v2 import paths keep their existing size budgets. It will be removed in mcp-use v3.

### Patch Changes

- @mcp-use/inspector@20.0.0-beta.39

## 2.0.0-beta.46

### Patch Changes

- Updated dependencies [24d2024]
  - @mcp-use/inspector@20.0.0-beta.38

## 2.0.0-beta.45

### Patch Changes

- a3edf35: Provide Vite client types through `mcp-use` so generated projects can import CSS, SVG, and other supported assets without maintaining custom declarations or depending directly on Vite.
- Updated dependencies [a3edf35]
  - @mcp-use/cli@4.0.0-beta.11
  - @mcp-use/inspector@20.0.0-beta.37

## 2.0.0-beta.44

### Minor Changes

- e53c958: Add `mcp-use login --device-code <code>` for securely redeeming short-lived, pre-approved device codes in non-interactive onboarding flows.

### Patch Changes

- Updated dependencies [e53c958]
  - @mcp-use/cli@4.0.0-beta.10
  - @mcp-use/inspector@20.0.0-beta.36

## 2.0.0-beta.43

### Patch Changes

- a0501f8: Track anonymous, content-free adoption of public React hooks inside MCP Views.
  - @mcp-use/inspector@20.0.0-beta.35

## 2.0.0-beta.42

### Patch Changes

- ac3d1eb: Harden browser launching, Inspector routes, and browser persistence. OAuth
  session values are encrypted at rest, secret connection fields are no longer
  persisted, Inspector assets and proxy/OAuth APIs are rate-limited, and CLI
  browser opening now validates HTTP(S) targets and uses shell-free launchers.
- Updated dependencies [ac3d1eb]
  - @mcp-use/inspector@20.0.0-beta.34

## 2.0.0-beta.41

### Minor Changes

- c991412: Remove the `mcp-use skills` command from the CLI. Coding-agent skills remain
  available through the `create-mcp-use-app` setup flow.

### Patch Changes

- Updated dependencies [c991412]
  - @mcp-use/cli@4.0.0-beta.9
  - @mcp-use/inspector@20.0.0-beta.33

## 2.0.0-beta.40

### Patch Changes

- Updated dependencies [042a082]
  - @mcp-use/inspector@20.0.0-beta.32

## 2.0.0-beta.39

### Patch Changes

- Updated dependencies [fa40e85]
  - @mcp-use/inspector@20.0.0-beta.31

## 2.0.0-beta.38

### Patch Changes

- 066f449: Report the published package version in anonymous SDK usage metrics by rebuilding
  prerelease artifacts after package versioning and before publication.
  - @mcp-use/inspector@20.0.0-beta.30

## 2.0.0-beta.37

### Patch Changes

- 5d70398: Add anonymous v2 server usage metrics for server composition, feature adoption,
  client protocol capabilities, and sampled operation outcomes. Persist a random
  per-server identity in the project's gitignored `.mcp-use/usage.json` when
  storage is available, while retaining runtime-scoped correlation and privacy
  safeguards.
  - @mcp-use/inspector@20.0.0-beta.29

## 2.0.0-beta.36

### Patch Changes

- 1a9b6fb: Correct framework and standalone CLI version reporting, and harden the packaged edge, start, dependency, and clean-install boundaries.
- Updated dependencies [1a9b6fb]
  - @mcp-use/cli@4.0.0-beta.8
  - @mcp-use/inspector@20.0.0-beta.28

## 2.0.0-beta.35

### Patch Changes

- 044962e: Forward the `MANUFACT_CHAT_URL` environment variable to the embedded Inspector. Previously only the standalone `@mcp-use/inspector` CLI read it, so `mcp-use start --with-inspector` (and `mcp-use dev`) served the Inspector without `window.__MANUFACT_CHAT_URL__`, leaving the hosted chat endpoint unconfigured at runtime. Both embedded mounts now pass it through to `mountInspector`, matching the standalone behavior.
  - @mcp-use/inspector@20.0.0-beta.27

## 2.0.0-beta.34

### Minor Changes

- c8c4174: Restore `ctx.sendNotification(method, params?)` for custom notifications related to the active MCP request. The v1-compatible helper now delegates to the official v2 request notification primitive without reintroducing sessions or cross-request state.

### Patch Changes

- @mcp-use/inspector@20.0.0-beta.26

## 2.0.0-beta.33

### Patch Changes

- Updated dependencies [b5151b5]
  - @mcp-use/cli@4.0.0-beta.7
  - @mcp-use/inspector@20.0.0-beta.25

## 2.0.0-beta.32

### Minor Changes

- 23bba3b: Restore the v1-compatible `ctx.client.can()`, `capabilities()`, `info()`, `extension()`, and `user()` helpers using v2 request-scoped metadata. Client capabilities and implementation details come from the modern MCP envelope, while normalized OpenAI caller hints come from ordinary request `_meta`; no metadata is cached across requests or treated as authenticated identity.

### Patch Changes

- @mcp-use/inspector@20.0.0-beta.24

## 2.0.0-beta.31

### Patch Changes

- 95d286e: Replace the transitive `pkg.pr.new` MCP v2 preview dependencies with registry-published SDK beta packages and the temporary npm build of ext-apps PR #720.
  - @mcp-use/inspector@20.0.0-beta.23

## 2.0.0-beta.30

### Minor Changes

- 8259292: Add `mcp-use start --tunnel` for production builds. The command waits for the server to bind, tunnels the actual port, prints the public MCP URL, reuses saved tunnel state, and releases the tunnel during startup failure or graceful shutdown. It composes with `--host` and `--with-inspector` while keeping tunnel code out of ordinary production startup.

### Patch Changes

- Updated dependencies [8259292]
  - @mcp-use/cli@4.0.0-beta.6
  - @mcp-use/inspector@20.0.0-beta.22

## 2.0.0-beta.29

### Minor Changes

- 192d193: Restore Hono as the server HTTP layer. Add typed custom routes and HTTP
  middleware directly on `MCPServer`, expose `server.fetch` as the single
  Web-standard serving boundary, and pass the active Hono context to MCP
  callbacks with `request` plus the deprecated `req` alias.

  Keep v1's `getHandler()` as a deprecated identity alias for `server.fetch`, but
  remove its duplicate lifecycle and configuration path. `getNodeHandler()` is
  not retained: Node's default path uses `server.listen()`, and custom Node
  servers use `toNodeHandler({ fetch: server.fetch })` from `mcp-use/node`.

- 192d193: Require `useCallTool("name")` names to resolve to exported server `ToolRef`
  values once `mcp-env.d.ts` registers the server entry. Add
  `useDynamicTool<Args, Result>("name")` as the explicit escape hatch for tools
  registered from runtime data, loops, or OpenAPI documents.

  Add `mcp-use typecheck`, which refreshes the managed `mcp-env.d.ts` entry
  bridge and then invokes the project's local TypeScript compiler with
  `--noEmit`. New projects scaffold the declaration and use this command in
  their `typecheck` script.

### Patch Changes

- Updated dependencies [192d193]
  - @mcp-use/cli@4.0.0-beta.5
  - @mcp-use/inspector@20.0.0-beta.21

## 2.0.0-beta.28

### Patch Changes

- a4c9c35: Install the Vite and Tailwind build pipeline with the CLI while keeping generated project manifests free of build-tool dependencies.
- Updated dependencies [a4c9c35]
  - @mcp-use/cli@4.0.0-beta.4
  - @mcp-use/inspector@20.0.0-beta.20

## 2.0.0-beta.27

### Patch Changes

- e451e20: Bundle the Vite and Tailwind build pipeline in the CLI so generated projects do not need build-tool dependencies.
- Updated dependencies [e451e20]
  - @mcp-use/cli@4.0.0-beta.3
  - @mcp-use/inspector@20.0.0-beta.19

## 2.0.0-beta.26

### Patch Changes

- c1c6c2b: Publish the optimized standalone Inspector and CLI packaging: ordinary mcp-use installs avoid the Inspector UI dependency graph, while Inspector, client tooling, and production opt-ins remain available on demand.
- Updated dependencies [c1c6c2b]
  - @mcp-use/inspector@20.0.0-beta.18
  - @mcp-use/cli@4.0.0-beta.2

## 2.0.0-beta.25

### Patch Changes

- eedeb4f: Restore complete Inspector relay support for MCP transport and OAuth discovery, registration, and token exchange. Keep confidential dynamic-client secrets in the server-side BFF, recover stale per-server browser OAuth and connection storage safely, isolate callback exchange from background reconnects, and tolerate unsupported optional inventory methods.

  Improve Inspector diagnostics and connection-list behavior with inline error details, a localhost recovery command for hosted callback rejections, newest-first servers, bottom scroll spacing, reliable favicon loading, and versioned revalidated standalone assets.

  Make the Inspector project-pinned local development tooling. Generated projects install `@mcp-use/inspector` as a dev dependency, and `mcp-use dev` dynamically calls its framework-neutral `mountInspector()` on the existing listener. The installed package now owns the only MCP/OAuth proxy and serves its `dist/app` browser bundle locally with no remote application fallback; production handlers no longer expose an Inspector shell or duplicate proxy implementation.

## 2.0.0-beta.24

### Minor Changes

- 786dbf6: Add `mcp-use build --inline` to embed each production view's bundled JavaScript and CSS directly in its MCP resource. External hashed view assets remain the default.

## 2.0.0-beta.23

### Patch Changes

- a3d8591: Make Inspector connection modes authoritative for MCP proxy routing. Auto mode now attempts a direct browser connection before falling back to the configured CORS proxy, Direct mode never uses or falls back to the proxy, and Proxy mode uses it immediately. Clear stale proxy settings when an existing Inspector connection changes modes, keep the server's built-in Inspector on direct origin-level OAuth metadata discovery when no proxy backend is mounted, bypass the browser HTTP cache for OAuth metadata so Origin-specific CORS responses cannot be reused across Inspector origins, make the server-tile Authenticate action clear stored OAuth discovery before starting a fresh flow, and discard authorization-server-generated client secrets from public browser DCR results instead of persisting them.

## 2.0.0-beta.22

### Patch Changes

- 6827ab2: Resolve the current Inspector beta once per page load, then load the entry script, stylesheet, and lazy chunks from the same immutable release. This prevents mixed-version CDN 404s while keeping embedded inspectors on the latest beta.

## 2.0.0-beta.21

### Patch Changes

- 686a5e2: Declare the MCP logging capability so `ctx.sendLog()` can deliver request-scoped log notifications.

## 2.0.0-beta.20

### Minor Changes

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

## 2.0.0-beta.19

### Minor Changes

- 7826695: Ship a Next.js drop-in adapter and harden sandbox view loading in the React client.

  **mcp-use**
  - Add `mcp-use/next` with `withMcpUse` and `createNextHandler` so MCP servers can mount inside Next.js App Router projects.
  - Teach `mcp-use dev` / `mcp-use build` to discover `--mcp-dir` / `--views-dir`, load Next-style `.env*` files, and shim Next server-only modules when building standalone from a Next host.
  - Add Next.js drop-in and standalone examples plus CI verification for the example suite.

  **@mcp-use/client**
  - Load blob sandboxes via `iframe.srcdoc` and delay blob URL revocation so React StrictMode remounts do not break view rendering.

## 2.0.0-beta.18

### Patch Changes

- c878835: Fix duplicated public assets in production builds and remove Scarf telemetry.

  **mcp-use**
  - Set `publicDir: false` on all Vite build steps so project `public/` is copied only to `.mcp-use/build/views/public/` (not duplicated at the build root or inside each view outDir).
  - Raise the view client build `chunkSizeWarningLimit` to reduce noisy warnings for large view bundles.

  **@mcp-use/client**
  - Remove Scarf download telemetry (`captureScarf`, beacon helpers, and related storage); PostHog remains the sole telemetry provider.

  **@mcp-use/inspector**
  - Drop inspector package-download Scarf tracking on init; update README and e2e docs to reflect PostHog-only telemetry.

## 2.0.0-beta.17

### Patch Changes

- fe4d3b2: Enable MCP view JS code splitting and polish inspector boot UX.

  **mcp-use**
  - Enable rolldown code splitting for per-view client builds (`chunkFileNames` alongside the entry chunk) for external assets and split chunks.
  - Paint a centered boot spinner in the managed inspector shell while the CDN bundle downloads.

  **@mcp-use/inspector**
  - Match the boot spinner placeholder in the CDN inspector shell.
  - Add top margin to tool error banners in the result panel.

  **create-mcp-use-app**
  - Fix scaffold README inspector links to `${basePath}/inspector` (`/mcp/inspector` by default).
  - Align the mcp-apps `mcp-env.d.ts` template comment with the auto-generated shim.

## 2.0.0-beta.16

### Patch Changes

- 2ee60d0: Fix `mcp-use dev` port auto-find and Vite env deprecation warning.
  - Replace deprecated Vite `envFile: false` with `envDir: false` in dev/build/view CLI paths.
  - On localhost-class binds, treat a port as taken when loopback (`127.0.0.1` or `::1`) already accepts connections — restores CLI v1 behavior when another process owns `*:port` (e.g. Next.js on macOS dual-stack).

## 2.0.0-beta.15

### Patch Changes

- d9c2023: Skip `dev/info` tunnel probes unless `mcp-use dev` injects `window.__MCP_DEV_CLI__`.

  **@mcp-use/inspector**
  - Gate tunnel metadata probes on `window.__MCP_DEV_CLI__ === true` instead of treating a missing `__MCP_INSPECTOR_MODE__` as non-standalone.

  **mcp-use**
  - Set `MCP_USE_DEV_CLI` in the dev CLI and inject `window.__MCP_DEV_CLI__ = true` into the inspector CDN shell so embedded dev sessions still sync tunnel state.

## 2.0.0-beta.14

### Minor Changes

- 6aa0857: Make MCP operation middleware type-safe by method. Exact patterns now correlate request params, `next()`, and return values; list middleware receives typed `Tool[]`, `Resource[]`, or `Prompt[]` arrays; and global `mcp:*` middleware preserves downstream results without exposing a cross-method replacement escape hatch. Category wildcards remain available for observer events. Observer events gain the same method-specific context and completion result types. Low-level typed entry adapters are available from the package root for advanced composition.

## 2.0.0-beta.13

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

## 2.0.0-beta.12

### Patch Changes

- 4810321: Fix `mcp-use client` UX after auto-installing `@mcp-use/client`: the connect command now continues in the same run by importing the client SDK from the project install location instead of the npx cache. OAuth connect prompts before opening a browser in a TTY (`--open` / `--no-open` override). `mcp-use client --help` prints client-specific usage instead of the top-level command list.
- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- 50df3a1: Refresh scaffold and example dependency pins: TypeScript `^7.0.2` (stable, replaces `7.0.1-rc`) and React `^19.2.7`.

## 2.0.0-beta.11

### Minor Changes

- 20d8f85: Auto-install `@mcp-use/client` when `mcp-use client` or `mcp-use screenshot` needs it and the package is missing. Installs into the nearest project when a `package.json` exists; otherwise uses a global sandbox at `~/.mcp-use/client-sdk/`. Fixes `npx mcp-use client connect …` without a separate client install step.

## 2.0.0-beta.10

### Minor Changes

- adebe07: Add `MCPServer.proxy()` for composing multiple upstream MCP servers through the
  optional `@mcp-use/client` v2 peer. HTTP upstreams are automatically namespaced
  and registered best-effort, authenticated connections use caller-managed bearer
  tokens or headers without browser OAuth, and ready `MCPConnection` instances can
  also be mounted with their negotiated server name as the namespace.

## 2.0.0-beta.9

### Minor Changes

- fa57403: Add v2 server branding with official MCP `icons` and `websiteUrl` identity metadata, automatic favicon selection, and fetch-native local, data URL, and remote favicon handling.

## 2.0.0-beta.8

### Minor Changes

- 4054510: Add typed static and callback completion providers for resource-template URI variables.

## 2.0.0-beta.7

### Minor Changes

- eabae55: Add the v2 `oauthBetterAuthProvider({ authURL })` resource-server adapter and a
  credential-free Hono example using Better Auth anonymous sign-in with stateless
  cookie sessions.

## 2.0.0-beta.6

### Minor Changes

- 6737ecc: Add MCP operation middleware, observer events, optional CORS, and universal handler mounting on the fetch-native v2 server.
  - **`server.use('mcp:…')`** — intercept tool/resource/prompt calls and list operations with a `next()` chain; typed `ctx.params` for `tools/call`, `resources/read`, and `prompts/get`
  - **`server.on('mcp:…')` / `server.on('mcp:…:complete')`** — read-only observers for logging and metrics (throws do not fail the request)
  - **`ServerConfig.cors`** — optional CORS on MCP-owned routes (`getHandler()` / `listen()`); pair with `allowedOrigins` for browser clients
  - **`getHandler()`** — universal web handler (raw `Request` or Hono-style `{ req: { raw } }`); **`getNodeHandler()`** — internal Node `(req, res)` bridge for custom `http.Server` composition
  - Export middleware helpers and types (`composeMiddleware`, `matchesPattern`, `MiddlewareContext`, `FrameworkHandler`, `CorsOptions`, …)

## 2.0.0-beta.5

### Minor Changes

- 14ae280: Add a `useFiles()` React hook with the familiar v1 upload/download shape for ChatGPT file uploads and temporary download URLs. The isolated files channel feature-detects only the optional `window.openai.uploadFile` and `window.openai.getFileDownloadUrl` extensions and does not read or mutate widget state.

## 2.0.0-beta.4

### Minor Changes

- 4f11e03: Revamp the production view build pipeline and deployment env surface.
  - **`mcp-use build`** emits hashed view assets on disk (`kind: "external"`) instead of inlining JS/CSS into the manifest; production serves bundles from `${basePath}/_mcp-use/views/<name>/`.
  - Add **`--with-inspector`** so the build manifest records inspector availability for `mcp-use start` (no longer always `true`).
  - Support **`MCP_ASSETS_URL`** at build time (rewrite manifest asset paths to CDN URLs) and runtime (resolve view `publicBase` and asset hrefs separately from **`MCP_URL`** server origin).
  - Add global CSP env: **`CSP_URLS`** (all four MCP Apps categories) and **`CSP_*_DOMAINS`** per-category overrides, merged with author `view.csp` before MCP auto-append.
  - Bundle **`@modelcontextprotocol/client`** as a runtime dependency for the CLI.

## 2.0.0-beta.2

### Patch Changes

- 69d5da9: Load the default Inspector UI from the npm `beta` dist-tag so Inspector beta fixes reach mcp-use beta users without waiting for another SDK release.

## 2.0.0-beta.1

### Minor Changes

- 389c7b8: Add `MCPServer.fromOpenAPI` to the v2 server, generating validated MCP tools and upstream HTTP request handlers from bundled OpenAPI documents, with a runnable National Weather Service example.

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
- 0d9dd27: Strip draft-07 `$schema` from tool `inputSchema` and `outputSchema` in `tools/list` responses. The v1 SDK stamps `http://json-schema.org/draft-07/schema#`, which v2 MCP clients reject when compiling output schemas; omitting `$schema` is accepted by both v1 and v2 clients (issue #1839).
