# @mcp-use/cli

## 5.7.1

### Patch Changes

- 0fe5fa1: Support experimental MCP Tasks. `callTool` now waits for a tool that answers with a task and returns its final result. Pass `onTask` to follow progress. The Inspector shows the status of a running task, and `mcp-use client <server> tools call <tool> --timeout <ms>` limits the whole task.
- 0fe5fa1: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).
- 0fe5fa1: Discard late input after task cancellation and keep long deadlines active while waiting for progress callbacks. Clarify that the screenshot timeout applies to the tool call and readiness polling.
- 0fe5fa1: Follow MCP Tasks even with a manually declared Tasks capability. Cancel active work when a progress or input callback fails, and reject task lookups after server shutdown. Clarify the screenshot timeout and the lifetime of Inspector run history.

## 5.7.1-canary.3

### Patch Changes

- 13b723e: Discard late input after task cancellation and keep long deadlines active while waiting for progress callbacks. Clarify that the screenshot timeout applies to the tool call and readiness polling.

## 5.7.1-canary.2

### Patch Changes

- d011284: Follow MCP Tasks even with a manually declared Tasks capability. Cancel active work when a progress or input callback fails, and reject task lookups after server shutdown. Clarify the screenshot timeout and the lifetime of Inspector run history.

## 5.7.1-canary.1

### Patch Changes

- 8b23228: Support experimental MCP Tasks. `callTool` now waits for a tool that answers with a task and returns its final result. Pass `onTask` to follow progress. The Inspector shows the status of a running task, and `mcp-use client <server> tools call <tool> --timeout <ms>` limits the whole task.

## 5.7.1-canary.0

### Patch Changes

- 834667a: Update the MCP SDK to 2.6.0. Servers can now read resources by their registered URI even when URL parsing changes it. Malformed `resources/read` and `prompts/get` requests now return Invalid params (`-32602`).

## 5.7.0

### Minor Changes

- e1b912c: Skill manifests include byte sizes and SHA-256 digests so clients can verify files. On `2026-07-28`, catalog responses also include cache hints.

  The CLI validates skills during development and builds. Quote numbers and booleans in `metadata` so all values are strings. Each skill defaults to a limit of 512 files and 16 MiB. Discovery skips hidden entries and symbolic links.

### Patch Changes

- e1b912c: Removed the unused internal `CloudApi` client. No command behaviour changes.
- e1b912c: The standalone inspector now listens on `127.0.0.1` by default. Under `NODE_ENV=production` it still listens on every interface (`::`, IPv4 and IPv6). Set a different address with `--host` or `INSPECTOR_HOST`; the Docker image sets `INSPECTOR_HOST=::`. When choosing a port it now skips one that another local server already holds on any loopback or wildcard address. On a loopback address it accepts only `localhost`, `127.0.0.1` and `[::1]` as the request host.

  The inspector API (`/inspector/api/*`: MCP proxy, OAuth proxy, events inbox) now accepts browser requests only from the inspector's own origin. It no longer sends `Access-Control-Allow-Origin: *`. To allow another origin, pass it in `allowedOrigins` to `mountInspector` (the existing `oauthProxyAllowedOrigins` option still works), or set `INSPECTOR_ALLOWED_ORIGINS` for the standalone CLI. Webhook deliveries continue to use signature verification. A host name that only looks like a loopback address, such as `127.example.com`, no longer counts as loopback: only `localhost`, `*.localhost`, `::1` and literal `127.x.x.x` addresses do.

  `mcp-use dev` applies the same origin rule to inspector API routes, including tunnel controls, whichever inspector version the project has installed.

## 5.7.0-canary.1

### Patch Changes

- 85312d2: The standalone inspector now listens on `127.0.0.1` by default. Under `NODE_ENV=production` it still listens on every interface (`::`, IPv4 and IPv6). Set a different address with `--host` or `INSPECTOR_HOST`; the Docker image sets `INSPECTOR_HOST=::`. When choosing a port it now skips one that another local server already holds on any loopback or wildcard address. On a loopback address it accepts only `localhost`, `127.0.0.1` and `[::1]` as the request host.

  The inspector API (`/inspector/api/*`: MCP proxy, OAuth proxy, events inbox) now accepts browser requests only from the inspector's own origin. It no longer sends `Access-Control-Allow-Origin: *`. To allow another origin, pass it in `allowedOrigins` to `mountInspector` (the existing `oauthProxyAllowedOrigins` option still works), or set `INSPECTOR_ALLOWED_ORIGINS` for the standalone CLI. Webhook deliveries continue to use signature verification. A host name that only looks like a loopback address, such as `127.example.com`, no longer counts as loopback: only `localhost`, `*.localhost`, `::1` and literal `127.x.x.x` addresses do.

  `mcp-use dev` applies the same origin rule to inspector API routes, including tunnel controls, whichever inspector version the project has installed.

## 5.7.0-canary.0

### Minor Changes

- 780c443: Skill manifests include byte sizes and SHA-256 digests so clients can verify files. On `2026-07-28`, catalog responses also include cache hints.

  The CLI validates skills during development and builds. Quote numbers and booleans in `metadata` so all values are strings. Each skill defaults to a limit of 512 files and 16 MiB. Discovery skips hidden entries and symbolic links.

### Patch Changes

- 0fc1d49: Removed the unused internal `CloudApi` client. No command behaviour changes.

## 5.6.4

### Patch Changes

- fa9140f: Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.4-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.3

### Patch Changes

- cc54c01: Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.3-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.2

### Patch Changes

- 9772cc9: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.
- 9772cc9: Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.2-canary.1

### Patch Changes

- c3fea2f: Update the official MCP SDK packages to 2.5.0 and Hono to 4.13.23. The SDK's prebuilt files carry their own copy of `fast-uri`; 2.3.1 shipped 3.1.0, which has published advisories for URI host confusion and path traversal, while 2.5.0 ships 3.1.9. `mcp-use` and `@mcp-use/cli` bundle that copy, and `mcp-use` also bundles Hono into its Node entry, so a dependency override in your app could not replace either one.

## 5.6.2-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.1

### Patch Changes

- 218c94a: MCP Events (experimental): when `onSubscribe` refuses a webhook renewal with an `EventsError`, the existing subscription is deleted, so deliveries stop at once instead of at expiry. New and renewed subscriptions always expire: `ttlMs: null` gets the default lifetime (`events.defaultTtlMs`, 24 hours) instead of never expiring. Subscriptions already stored with no expiry keep it until they are renewed or unsubscribed. `mcp-use dev` now sets `MCP_USE_EVENTS_INSECURE=1` unless `.env` sets it, including with `--tunnel` or a non-loopback `--host`, so a tunnel started from the Inspector behaves the same as `--tunnel`; it prints a warning when a tunnel starts or `--host` is not loopback. Set `MCP_USE_EVENTS_INSECURE=0` in `.env` to keep the production checks.
- 218c94a: Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.1-canary.1

### Patch Changes

- 1a6a4f0: MCP Events (experimental): when `onSubscribe` refuses a webhook renewal with an `EventsError`, the existing subscription is deleted, so deliveries stop at once instead of at expiry. New and renewed subscriptions always expire: `ttlMs: null` gets the default lifetime (`events.defaultTtlMs`, 24 hours) instead of never expiring. Subscriptions already stored with no expiry keep it until they are renewed or unsubscribed. `mcp-use dev` now sets `MCP_USE_EVENTS_INSECURE=1` unless `.env` sets it, including with `--tunnel` or a non-loopback `--host`, so a tunnel started from the Inspector behaves the same as `--tunnel`; it prints a warning when a tunnel starts or `--host` is not loopback. Set `MCP_USE_EVENTS_INSECURE=0` in `.env` to keep the production checks.

## 5.6.1-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.6.0

### Minor Changes

- 626382e: MCP Events: `server.event()` with `emit(data, { eventId })`, served in two dialects chosen per request: ChatGPT's (webhook) and the official `io.modelcontextprotocol/events` extension (webhook and `events/poll`, `notifications/events/list_changed`, `Mcp-Name`/`Mcp-Param-*` validation, SEP error codes). Callback verification, Standard Webhooks signing with retries, memory, file (`mcp-use dev`) and Upstash REST storage (`mcp-use/events`), client poll, subscribe and webhook receiver helpers (`@mcp-use/client/events`) and `useMcpEvent` (`@mcp-use/client/react`), the Inspector Events tab, and `mcp-use client <server> events` and `mcp-use events subscriptions` CLI commands.

## 5.6.0-canary.0

### Minor Changes

- 9e4210b: MCP Events: `server.event()` with `emit(data, { eventId })`, served in two dialects chosen per request: ChatGPT's (webhook) and the official `io.modelcontextprotocol/events` extension (webhook and `events/poll`, `notifications/events/list_changed`, `Mcp-Name`/`Mcp-Param-*` validation, SEP error codes). Callback verification, Standard Webhooks signing with retries, memory, file (`mcp-use dev`) and Upstash REST storage (`mcp-use/events`), client poll, subscribe and webhook receiver helpers (`@mcp-use/client/events`) and `useMcpEvent` (`@mcp-use/client/react`), the Inspector Events tab, and `mcp-use client <server> events` and `mcp-use events subscriptions` CLI commands.

## 5.5.0

### Minor Changes

- 5564559: **Breaking:** eval suite files have a new format. `task` (what the model is asked) replaces `flow`, `judge` replaces `rubric`, and `required-tools` lists tools the model must call at least once, anywhere in the run. `clients` has one key per client (`manufact-inspector`, `claude-code`, `codex`, `pi`, `chatgpt-web`, `claude-web`), each with `model` or `models` (`model: default` runs a web app's default model) and `tool-search` for `claude-code`. `disallowed-tools` lists tools hidden from the model; Manufact Inspector and the agent harnesses hide them, and the web and native apps can't. Every key the format defines is kebab-case. A file's `id` may also be the suite's UUID.

  The CLI owns the format and writes suites through Cloud's JSON API (`task`, `judge`, `requiredTools`, `disallowedTools`, `clients`). `evals push` checks every file before writing any, so an invalid file, an unknown UUID or two files naming the same suite lists each file's error and writes nothing; it then creates or updates one suite per file, and a suite Cloud rejects is reported while the others are written. `clients` is required: a file without it fails the checks, so a push never relies on Cloud's default model. A push keeps the experimental clients (Cursor, the native apps) that files can't name. `evals push --dry-run` runs the checks and prints what would be created or updated. `evals export` and `evals get` render the file locally; a suite that runs only on experimental clients exports without `clients`, with a comment and a warning saying to add one before pushing. `evals list --json` and `get --json` return `task`, `judge`, `requiredTools`, `disallowedTools` and `clients`. A suite in the old multi-turn format is not exported: `evals export` and `evals get` fail with `eval_suite_needs_migration` and tell you to run `mcp-use evals migrate <suite-id>`. `evals migrate` moves old-format suites to the new format (their turns become the task, their per-turn checks become required tools): without suite IDs it migrates every suite still in the old format, and `--dry-run` lists them without changing anything.

- 5564559: **Breaking:** eval suite files need a top-level `id`: the suite's slug, its ID within the server (lowercase letters and digits in groups joined by single hyphens, at most 64 characters), or the UUID of an existing suite. It is never derived from `name`, so a file without one fails, and the error shows how to add one. `evals push` now matches files to suites by `id` instead of by name: it updates the suite with that slug, or creates one with it, and prints `Created` or `Updated` per file, so renaming a suite in its file keeps the same suite. Two files with the same `id` fail the push before anything is sent. `evals create` refuses an `id` a suite already has (`eval_suite_exists`), and `evals update --file` updates only the suite the file's `id` names, keeping its slug; Cloud refuses a slug another suite holds.

  A suite ID is now the suite's UUID or its slug wherever a suite is selected: `evals get`, `export`, `update`, `rm`, `run` and `runs --suite`. A UUID match wins over a slug. Names and file paths are still rejected with `eval_suite_not_found`.

  `evals export` writes `id: <slug>` first, and `--out` with a directory writes `<slug>.yaml` inside it. `evals list` and `get --json` add `slug` next to `id` (the UUID); `create`, `update` and `rm` print and return both.

  Suite IDs need a Manufact Cloud that returns suite slugs. Against an older one, selecting suites by UUID still works, and `push` (and a `create` or `update` whose response has no slug) fails with `eval_suite_ids_unsupported` rather than creating duplicates.

- 5564559: **Breaking:** every argument that selects an existing eval suite now takes a suite ID only, because suite names aren't unique: `evals get`, `export`, `update`, `rm`, `run` and `runs --suite`. Suite names, suite files and directories are no longer accepted there; an argument that isn't a suite ID fails with `eval_suite_not_found` and points to `mcp-use evals list`. `evals run --all` is unchanged, and suite files still supply suite content through `evals push` (which matches files to suites by their `id`), `create --file` and `update <suite-id> --file`.

  **Breaking:** `checklist run` and `checklist get` `--markdown-file` now write the same report as the Manufact GitHub app's publishing check: it starts with `## Publishing checks`, then an outcome title (for example `Ready to submit` or `2 required fixes before submission`), a summary, and Required fixes, Policy concerns and Recommendations tables (up to 10 rows each; live tests excluded), and ends with a dashboard link. The collapsible "Prompt for AI agents" block now uses the fix prompt Manufact Cloud returns with the run, and is left out when Cloud returns none. Like the app's output, the report stays under 50,000 bytes: findings that don't fit are cut with "More findings in the checklist.", and a fix prompt that doesn't fit is shortened with a note.

  `checklist run`, `get` and `cancel` add `fixPrompt` (`string | null`) to their `--json` and `--json-file` result: Cloud's copyable prompt for fixing the run's failed checks, or `null` when Cloud returns none.

### Patch Changes

- 5564559: `evals options` labels the web apps `chatgpt-web` and `claude-web`, the keys suite files use. `evals export` warns when `claude-code` models disagree on tool search (one sets it and another leaves it unset, or they set different values), since a file holds one setting for all of them and keeps the first one set.
- 5564559: `evals run` still runs a suite in the old multi-turn format, but prints a `!` line telling you to run `mcp-use evals migrate <suite-id> --server <server>` (and `mcp-use evals migrate --server <server>` when several suites are old) with a link to the migration docs, and lists those suites under `needsMigration` in `--json` and `--json-file`, each with its `command` and dashboard `editUrl`.

## 5.5.0-canary.1

### Patch Changes

- 0b0f4ed: `evals options` labels the web apps `chatgpt-web` and `claude-web`, the keys suite files use. `evals export` warns when `claude-code` models disagree on tool search (one sets it and another leaves it unset, or they set different values), since a file holds one setting for all of them and keeps the first one set.

## 5.5.0-canary.0

### Minor Changes

- f26e933: **Breaking:** eval suite files have a new format. `task` (what the model is asked) replaces `flow`, `judge` replaces `rubric`, and `required-tools` lists tools the model must call at least once, anywhere in the run. `clients` has one key per client (`manufact-inspector`, `claude-code`, `codex`, `pi`, `chatgpt-web`, `claude-web`), each with `model` or `models` (`model: default` runs a web app's default model) and `tool-search` for `claude-code`. `disallowed-tools` lists tools hidden from the model; Manufact Inspector and the agent harnesses hide them, and the web and native apps can't. Every key the format defines is kebab-case. A file's `id` may also be the suite's UUID.

  The CLI owns the format and writes suites through Cloud's JSON API (`task`, `judge`, `requiredTools`, `disallowedTools`, `clients`). `evals push` checks every file before writing any, so an invalid file, an unknown UUID or two files naming the same suite lists each file's error and writes nothing; it then creates or updates one suite per file, and a suite Cloud rejects is reported while the others are written. `clients` is required: a file without it fails the checks, so a push never relies on Cloud's default model. A push keeps the experimental clients (Cursor, the native apps) that files can't name. `evals push --dry-run` runs the checks and prints what would be created or updated. `evals export` and `evals get` render the file locally; a suite that runs only on experimental clients exports without `clients`, with a comment and a warning saying to add one before pushing. `evals list --json` and `get --json` return `task`, `judge`, `requiredTools`, `disallowedTools` and `clients`. A suite in the old multi-turn format is not exported: `evals export` and `evals get` fail with `eval_suite_needs_migration` and tell you to run `mcp-use evals migrate <suite-id>`. `evals migrate` moves old-format suites to the new format (their turns become the task, their per-turn checks become required tools): without suite IDs it migrates every suite still in the old format, and `--dry-run` lists them without changing anything.

- f26e933: **Breaking:** eval suite files need a top-level `id`: the suite's slug, its ID within the server (lowercase letters and digits in groups joined by single hyphens, at most 64 characters), or the UUID of an existing suite. It is never derived from `name`, so a file without one fails, and the error shows how to add one. `evals push` now matches files to suites by `id` instead of by name: it updates the suite with that slug, or creates one with it, and prints `Created` or `Updated` per file, so renaming a suite in its file keeps the same suite. Two files with the same `id` fail the push before anything is sent. `evals create` refuses an `id` a suite already has (`eval_suite_exists`), and `evals update --file` updates only the suite the file's `id` names, keeping its slug; Cloud refuses a slug another suite holds.

  A suite ID is now the suite's UUID or its slug wherever a suite is selected: `evals get`, `export`, `update`, `rm`, `run` and `runs --suite`. A UUID match wins over a slug. Names and file paths are still rejected with `eval_suite_not_found`.

  `evals export` writes `id: <slug>` first, and `--out` with a directory writes `<slug>.yaml` inside it. `evals list` and `get --json` add `slug` next to `id` (the UUID); `create`, `update` and `rm` print and return both.

  Suite IDs need a Manufact Cloud that returns suite slugs. Against an older one, selecting suites by UUID still works, and `push` (and a `create` or `update` whose response has no slug) fails with `eval_suite_ids_unsupported` rather than creating duplicates.

- f26e933: **Breaking:** every argument that selects an existing eval suite now takes a suite ID only, because suite names aren't unique: `evals get`, `export`, `update`, `rm`, `run` and `runs --suite`. Suite names, suite files and directories are no longer accepted there; an argument that isn't a suite ID fails with `eval_suite_not_found` and points to `mcp-use evals list`. `evals run --all` is unchanged, and suite files still supply suite content through `evals push` (which matches files to suites by their `id`), `create --file` and `update <suite-id> --file`.

  **Breaking:** `checklist run` and `checklist get` `--markdown-file` now write the same report as the Manufact GitHub app's publishing check: it starts with `## Publishing checks`, then an outcome title (for example `Ready to submit` or `2 required fixes before submission`), a summary, and Required fixes, Policy concerns and Recommendations tables (up to 10 rows each; live tests excluded), and ends with a dashboard link. The collapsible "Prompt for AI agents" block now uses the fix prompt Manufact Cloud returns with the run, and is left out when Cloud returns none. Like the app's output, the report stays under 50,000 bytes: findings that don't fit are cut with "More findings in the checklist.", and a fix prompt that doesn't fit is shortened with a note.

  `checklist run`, `get` and `cancel` add `fixPrompt` (`string | null`) to their `--json` and `--json-file` result: Cloud's copyable prompt for fixing the run's failed checks, or `null` when Cloud returns none.

### Patch Changes

- f26e933: `evals run` still runs a suite in the old multi-turn format, but prints a `!` line telling you to run `mcp-use evals migrate <suite-id> --server <server>` (and `mcp-use evals migrate --server <server>` when several suites are old) with a link to the migration docs, and lists those suites under `needsMigration` in `--json` and `--json-file`, each with its `command` and dashboard `editUrl`.

## 5.4.1

### Patch Changes

- 7f2abf9: `evals run` no longer stops at the first suite that fails to start. Dropped connections, timeouts, 5xx and 429 responses get up to 3 attempts. Before a start whose answer was lost is sent again, the CLI looks for a run it created (with the requested `--profile`) and uses it; this is best effort, so a suite can occasionally start twice. A suite Cloud rejects is skipped, and 401/403 stops further starts. The runs that started are still waited for and reported, and the suites without a run are listed under `notStarted` in the JSON, `--json-file` and the Markdown report, including when no suite started. The command exits 1 when any suite didn't start.

  When `evals run --wait` is stopped, each run is reported as it answers, so one slow cancel no longer hides the others, and a cancel Cloud hasn't answered yet is reported as requested (with the command to check it) instead of as a failure.

- 7f2abf9: Project-scoped Cloud commands such as `evals run` now act in the organization that owns `--server` (or `MANUFACT_SERVER`) when no `--org`, `MANUFACT_ORG`, link or active organization chooses one, instead of failing with "No active organization." for users in several organizations without a dashboard default.
- 7f2abf9: Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.4.1-canary.1

### Patch Changes

- 3d64137: `evals run` no longer stops at the first suite that fails to start. Dropped connections, timeouts, 5xx and 429 responses get up to 3 attempts. Before a start whose answer was lost is sent again, the CLI looks for a run it created (with the requested `--profile`) and uses it; this is best effort, so a suite can occasionally start twice. A suite Cloud rejects is skipped, and 401/403 stops further starts. The runs that started are still waited for and reported, and the suites without a run are listed under `notStarted` in the JSON, `--json-file` and the Markdown report, including when no suite started. The command exits 1 when any suite didn't start.

  When `evals run --wait` is stopped, each run is reported as it answers, so one slow cancel no longer hides the others, and a cancel Cloud hasn't answered yet is reported as requested (with the command to check it) instead of as a failure.

- fc3efbe: Project-scoped Cloud commands such as `evals run` now act in the organization that owns `--server` (or `MANUFACT_SERVER`) when no `--org`, `MANUFACT_ORG`, link or active organization chooses one, instead of failing with "No active organization." for users in several organizations without a dashboard default.

## 5.4.1-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.4.0

### Minor Changes

- 9663941: feat(cli): add `--profile <id>` to `mcp-use evals run` to sign in with a chosen profile instead of the server's own. If Manufact Cloud doesn't apply the profile, the run is cancelled and the command fails rather than reporting results for the wrong account.
- 9663941: feat(cli): add `mcp-use evals` to define eval suites as YAML files, push them to Manufact Cloud, run them (`--wait` for CI), and read results. Files are validated locally and match the Manufact MCP eval tools' shape.

### Patch Changes

- 9663941: fix(cli): a key from `MANUFACT_TOKEN` or `MCP_USE_API_KEY` no longer inherits the organization saved with a different logged-in key, which failed with "The saved organization is no longer one of yours" when the two keys belong to different accounts or Clouds.

## 5.4.0-canary.0

### Minor Changes

- d315301: feat(cli): add `--profile <id>` to `mcp-use evals run` to sign in with a chosen profile instead of the server's own. If Manufact Cloud doesn't apply the profile, the run is cancelled and the command fails rather than reporting results for the wrong account.
- d1fc432: feat(cli): add `mcp-use evals` to define eval suites as YAML files, push them to Manufact Cloud, run them (`--wait` for CI), and read results. Files are validated locally and match the Manufact MCP eval tools' shape.

### Patch Changes

- d1fc432: fix(cli): a key from `MANUFACT_TOKEN` or `MCP_USE_API_KEY` no longer inherits the organization saved with a different logged-in key, which failed with "The saved organization is no longer one of yours" when the two keys belong to different accounts or Clouds.

## 5.3.0

### Minor Changes

- 343a803: `mcp-use checklist run` takes `--url` and `--profile` for External URL servers: check another MCP URL, such as a preview deployment, and authenticate with a chosen profile instead of the server's.

## 5.3.0-canary.0

### Minor Changes

- 2104fb8: `mcp-use checklist run` takes `--url` and `--profile` for External URL servers: check another MCP URL, such as a preview deployment, and authenticate with a chosen profile instead of the server's.

## 5.2.0

### Minor Changes

- 33279c8: Add `--fail-on <none|failed|warnings>` to `mcp-use checklist run` so CI jobs can fail when publishing checks fail. Policy-review findings count as warnings, as on the dashboard. Add `--json-file <path>` to write the JSON result to a file while the readable report still prints. Add `--markdown-file <path>` to `checklist run` and `checklist get` to write a Markdown report laid out like the dashboard. It includes the dashboard's fix prompt in a collapsed "Prompt for AI agents" block. The JSON result now includes the run's `score` and `targetUrl`. The terminal report counts policy concerns the same way as the dashboard. While waiting for a run, `checklist run` now retries status checks that fail with a network error, timeout, rate limit or server error, using exponential backoff, instead of exiting while the run continues on Manufact Cloud.

## 5.2.0-canary.0

### Minor Changes

- c5d21ce: Add `--fail-on <none|failed|warnings>` to `mcp-use checklist run` so CI jobs can fail when publishing checks fail. Policy-review findings count as warnings, as on the dashboard. Add `--json-file <path>` to write the JSON result to a file while the readable report still prints. Add `--markdown-file <path>` to `checklist run` and `checklist get` to write a Markdown report laid out like the dashboard. It includes the dashboard's fix prompt in a collapsed "Prompt for AI agents" block. The JSON result now includes the run's `score` and `targetUrl`. The terminal report counts policy concerns the same way as the dashboard. While waiting for a run, `checklist run` now retries status checks that fail with a network error, timeout, rate limit or server error, using exponential backoff, instead of exiting while the run continues on Manufact Cloud.

## 5.1.1

### Patch Changes

- 4b2e49e: Load `@mcp-use/client` right after `mcp-use client` or `mcp-use screenshot` auto-installs it. On Node 24 and 25 the first run installed the package but still reported `@mcp-use/client is not installed`, because Node cached the failed lookup from the import that triggered the install. The CLI now finds the installed copy with `module.findPackageJSON` and imports its entry file. The CLI also no longer replaces `globalThis.localStorage` at startup and before loading the client; the client and server stop reading it in Node instead.
- 4b2e49e: `mcp-use client` and `mcp-use screenshot` use the `@mcp-use/client` already installed in your project, including when the CLI runs through `npx`. When no copy is found, they install it into `~/.mcp-use/client-sdk` and no longer add it to your project. Before, running the CLI with `npx` in a pnpm project ran `npm install` there, which crashed with `Cannot read properties of null (reading 'matches')` or wrote a `package-lock.json` next to `pnpm-lock.yaml` (#3081).

  With `--json`, a missing `@mcp-use/client` still fails with `client_install_required`, now without an `npm install` next step: the message says to install it in the project with its package manager.

- 4b2e49e: Interactive OAuth in `mcp-use client` no longer fails after 10 seconds at the "Press Enter to open your browser" prompt. The prompt now runs outside the HTTP connection timeout, so `--auth-timeout` governs the whole sign-in, and it closes when that sign-in succeeds, times out or is cancelled. `mcp-use client` and `mcp-use screenshot` also hide the client SDK's info logs; set `MCP_USE_LOG_LEVEL` or `DEBUG` to show them.
- 4b2e49e: create-mcp-use-app now applies the same project name rule to the command-line argument as to the interactive prompt: letters, numbers, hyphens and underscores only. A name like `"my app"` is rejected with a suggestion (`my-app`) instead of creating a directory whose `cd` hint breaks when pasted into a shell. `mcp-use build` now prints the output path with one separator style, so Windows shows `.mcp-use\build\index.js` instead of `.mcp-use\build/index.js`.
- 4b2e49e: Rebuild bundled workspace code and synchronize published internal package metadata.
- 4b2e49e: Print a failed tool's error text with `mcp-use screenshot`. Before, the text output said only "Tool <name> returned an error." and the reason was visible only with `--json`. JSON output is unchanged.

## 5.1.1-canary.5

### Patch Changes

- 0130e50: `mcp-use client` and `mcp-use screenshot` use the `@mcp-use/client` already installed in your project, including when the CLI runs through `npx`. When no copy is found, they install it into `~/.mcp-use/client-sdk` and no longer add it to your project. Before, running the CLI with `npx` in a pnpm project ran `npm install` there, which crashed with `Cannot read properties of null (reading 'matches')` or wrote a `package-lock.json` next to `pnpm-lock.yaml` (#3081).

  With `--json`, a missing `@mcp-use/client` still fails with `client_install_required`, now without an `npm install` next step: the message says to install it in the project with its package manager.

## 5.1.1-canary.4

### Patch Changes

- c8f90f5: Print a failed tool's error text with `mcp-use screenshot`. Before, the text output said only "Tool <name> returned an error." and the reason was visible only with `--json`. JSON output is unchanged.

## 5.1.1-canary.3

### Patch Changes

- 018ba48: Interactive OAuth in `mcp-use client` no longer fails after 10 seconds at the "Press Enter to open your browser" prompt. The prompt now runs outside the HTTP connection timeout, so `--auth-timeout` governs the whole sign-in, and it closes when that sign-in succeeds, times out or is cancelled. `mcp-use client` and `mcp-use screenshot` also hide the client SDK's info logs; set `MCP_USE_LOG_LEVEL` or `DEBUG` to show them.

## 5.1.1-canary.2

### Patch Changes

- 9eba5b3: create-mcp-use-app now applies the same project name rule to the command-line argument as to the interactive prompt: letters, numbers, hyphens and underscores only. A name like `"my app"` is rejected with a suggestion (`my-app`) instead of creating a directory whose `cd` hint breaks when pasted into a shell. `mcp-use build` now prints the output path with one separator style, so Windows shows `.mcp-use\build\index.js` instead of `.mcp-use\build/index.js`.

## 5.1.1-canary.1

### Patch Changes

- c4c27e0: Load `@mcp-use/client` right after `mcp-use client` or `mcp-use screenshot` auto-installs it. On Node 24 and 25 the first run installed the package but still reported `@mcp-use/client is not installed`, because Node cached the failed lookup from the import that triggered the install. The CLI now finds the installed copy with `module.findPackageJSON` and imports its entry file. The CLI also no longer replaces `globalThis.localStorage` at startup and before loading the client; the client and server stop reading it in Node instead.

## 5.1.1-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.1.0

### Minor Changes

- 654523d: Add `mcp-use feedback send` for explicit CLI reports to PostHog, with a single positional message, anonymous identity, JSON receipts, bounded delivery, and actionable errors. Keep report contents separate from passive usage analytics and document the command for people and coding agents.
- 654523d: Add `mcp-use analytics catalog` and `analytics query` for live schema discovery and scoped read-only ClickHouse SQL through Manufact Cloud. Include time and branch selection, bounded results, JSON metadata, and a bundled `manufact-analytics` skill with SQL and interpretation guidance.

### Patch Changes

- 654523d: Print a failed tool's error text with `mcp-use client <server> tools call`. Before, the text output said only "Tool <name> returned an error." and the reason was visible only with `--json`. JSON output is unchanged.
- 654523d: Track anonymous CLI adoption and command usage in PostHog with a persistent random installation ID, allowlisted command names, version/platform metadata, and CI filtering. Honor MCP_USE_ANONYMIZED_TELEMETRY=false and DO_NOT_TRACK=1, omit argument values, and keep capture failures silent and bounded.
- 654523d: Fix dev-server routing for shared view imports when no landing page exists, and respect configured views directories including `--views-dir` and `--mcp-dir`.

  Handle URL-encoded view and shared-module paths consistently, preserve reserved-route exclusions for raw and decoded URLs, and use module-graph routing for views configured at the project root.

- 654523d: Link the landing page to the server's Inspector only when the CLI has mounted it. Pass its request-resolved URL through landing data and the optional `inspectorUrl` input to `getInstallTargets()`, keeping the hosted Inspector fallback for plain servers, `dev --no-inspector`, and `start` without `--with-inspector`. Mounted links prefill the MCP endpoint and open the Chat tab.
- 654523d: Automatically version production view resource URIs with the build ID, keeping tool metadata, tool results, registered resources, and OAuth view access consistent. Every replica of a build shares the same URI, and a new build gets a fresh host cache key. Development view URIs remain unversioned.

## 5.1.0-canary.4

### Patch Changes

- 98a1850: Link the landing page to the server's Inspector only when the CLI has mounted it. Pass its request-resolved URL through landing data and the optional `inspectorUrl` input to `getInstallTargets()`, keeping the hosted Inspector fallback for plain servers, `dev --no-inspector`, and `start` without `--with-inspector`. Mounted links prefill the MCP endpoint and open the Chat tab.

## 5.1.0-canary.3

### Patch Changes

- 3860a16: Automatically version production view resource URIs with the build ID, keeping tool metadata, tool results, registered resources, and OAuth view access consistent. Every replica of a build shares the same URI, and a new build gets a fresh host cache key. Development view URIs remain unversioned.

## 5.1.0-canary.2

### Patch Changes

- a610070: Print a failed tool's error text with `mcp-use client <server> tools call`. Before, the text output said only "Tool <name> returned an error." and the reason was visible only with `--json`. JSON output is unchanged.

## 5.1.0-canary.1

### Minor Changes

- a22376b: Add `mcp-use feedback send` for explicit CLI reports to PostHog, with a single positional message, anonymous identity, JSON receipts, bounded delivery, and actionable errors. Keep report contents separate from passive usage analytics and document the command for people and coding agents.
- 3169325: Add `mcp-use analytics catalog` and `analytics query` for live schema discovery and scoped read-only ClickHouse SQL through Manufact Cloud. Include time and branch selection, bounded results, JSON metadata, and a bundled `manufact-analytics` skill with SQL and interpretation guidance.

### Patch Changes

- 4859469: Track anonymous CLI adoption and command usage in PostHog with a persistent random installation ID, allowlisted command names, version/platform metadata, and CI filtering. Honor MCP_USE_ANONYMIZED_TELEMETRY=false and DO_NOT_TRACK=1, omit argument values, and keep capture failures silent and bounded.

## 5.0.1-canary.0

### Patch Changes

- f1da1fa: Fix dev-server routing for shared view imports when no landing page exists, and respect configured views directories including `--views-dir` and `--mcp-dir`.

  Handle URL-encoded view and shared-module paths consistently, preserve reserved-route exclusions for raw and decoded URLs, and use module-graph routing for views configured at the project root.

## 5.0.0

### Major Changes

- d57fa5e: Rewrite the Manufact Cloud CLI for agents with typed requests, consistent JSON results and errors, framework-independent deployment, project links in .manufact, scoped environment variables, and Cloud management commands. Install the version-matched Manufact Cloud skill with skills install. Update the framework's bundled CLI without changing its server APIs.

### Patch Changes

- b97451e: Add organization members and invitations, publishing checklist commands, and alert rules using dashboard-compatible YAML with optimistic concurrency for updates and deletion.
- a9b6557: `login`, `logout` and `whoami` are rewritten for agents and the current Manufact Cloud API.
  - Without a TTY, or with `--json`, `login` prints the device code as JSON and exits. `login --device-code <code>` finishes the login once the code is approved.
  - A device login creates an API key named `CLI · <hostname>` and stores it in `~/.manufact/auth.json` (mode 0600). A credential in `~/.mcp-use/config.json` moves there automatically.
  - `MANUFACT_TOKEN` overrides the stored key. `MCP_USE_API_KEY` is still read.
  - `logout` revokes the key `login` created and always deletes the local credential. A failed revoke is a warning, not an error.
  - `whoami` shows the email, the active organization, the key's name and where the key comes from.
  - Identity and organization lookups use documented Cloud endpoints.

- 715874b: Add a generated, typed Manufact Cloud client and move `mcp-use deployments get` onto it. With `--json`, `deployments get` now prints errors on stdout as `{ "error": { code, message, nextSteps } }` instead of on stderr, and a network failure exits 1 with `cloud_unreachable` instead of exiting 2. Its successful output is unchanged.
- 9be9d1f: Rewrite Cloud deployment around typed API calls and framework-independent sources. Deployments wait for a running state by default, with `--no-wait` for immediate results. Add external MCP endpoint registration and validation, scope deployment environment variables to the selected production or preview branch, and use the shared `.manufact/` project link and command output conventions.
- 4c747f7: Rewrite Cloud deployment, server, organization, log, and environment commands on the shared typed transport. Add deployment promotion, scoped write-only environment commands, repository settings, IP allow ranges, and organization branding. Move log and environment operations into top-level commands and use rm/remove consistently.
- b085554: Add scriptable domain management and GitHub App connection, installation, and repository commands.
- 680943b: Reorganize the CLI source by concern (`bin`, `core`, `build`, `client`, `cloud`) with no change to commands or published entry points, and stop ignoring the retired Vibe `.dev-server-logs.txt` file in the dev server's file watcher.
- ae8c4b8: Add `mcp-use link` and `mcp-use unlink`. `link --server <id-or-slug>` checks that the server exists and that you can access it, then saves `{ orgId, serverId }` in `.manufact/project.json` and adds `.manufact/` to the project's `.gitignore`. Without a terminal, `link` needs `--server` (or `MANUFACT_SERVER`) and otherwise exits 2 with `project_not_linked`. `link` resolves the server from `--server`, then `MANUFACT_SERVER`, then the existing link, and the organization from `--org`, then `MANUFACT_ORG`, then the link, then the active organization. `deploy` now reads and writes the link in `.manufact/project.json`; a link in `.mcp-use/cloud/link.json` from an older CLI is moved there automatically.
- 30784bc: Rebuild bundled workspace code and synchronize published internal package metadata.

## 5.0.0-canary.1

### Major Changes

- d57fa5e: Rewrite the Manufact Cloud CLI for agents with typed requests, consistent JSON results and errors, framework-independent deployment, project links in .manufact, scoped environment variables, and Cloud management commands. Install the version-matched Manufact Cloud skill with skills install. Update the framework's bundled CLI without changing its server APIs.

### Patch Changes

- b97451e: Add organization members and invitations, publishing checklist commands, and alert rules using dashboard-compatible YAML with optimistic concurrency for updates and deletion.
- a9b6557: `login`, `logout` and `whoami` are rewritten for agents and the current Manufact Cloud API.
  - Without a TTY, or with `--json`, `login` prints the device code as JSON and exits. `login --device-code <code>` finishes the login once the code is approved.
  - A device login creates an API key named `CLI · <hostname>` and stores it in `~/.manufact/auth.json` (mode 0600). A credential in `~/.mcp-use/config.json` moves there automatically.
  - `MANUFACT_TOKEN` overrides the stored key. `MCP_USE_API_KEY` is still read.
  - `logout` revokes the key `login` created and always deletes the local credential. A failed revoke is a warning, not an error.
  - `whoami` shows the email, the active organization, the key's name and where the key comes from.
  - Identity and organization lookups use documented Cloud endpoints.

- 715874b: Add a generated, typed Manufact Cloud client and move `mcp-use deployments get` onto it. With `--json`, `deployments get` now prints errors on stdout as `{ "error": { code, message, nextSteps } }` instead of on stderr, and a network failure exits 1 with `cloud_unreachable` instead of exiting 2. Its successful output is unchanged.
- 9be9d1f: Rewrite Cloud deployment around typed API calls and framework-independent sources. Deployments wait for a running state by default, with `--no-wait` for immediate results. Add external MCP endpoint registration and validation, scope deployment environment variables to the selected production or preview branch, and use the shared `.manufact/` project link and command output conventions.
- 4c747f7: Rewrite Cloud deployment, server, organization, log, and environment commands on the shared typed transport. Add deployment promotion, scoped write-only environment commands, repository settings, IP allow ranges, and organization branding. Move log and environment operations into top-level commands and use rm/remove consistently.
- b085554: Add scriptable domain management and GitHub App connection, installation, and repository commands.
- 680943b: Reorganize the CLI source by concern (`bin`, `core`, `build`, `client`, `cloud`) with no change to commands or published entry points, and stop ignoring the retired Vibe `.dev-server-logs.txt` file in the dev server's file watcher.
- ae8c4b8: Add `mcp-use link` and `mcp-use unlink`. `link --server <id-or-slug>` checks that the server exists and that you can access it, then saves `{ orgId, serverId }` in `.manufact/project.json` and adds `.manufact/` to the project's `.gitignore`. Without a terminal, `link` needs `--server` (or `MANUFACT_SERVER`) and otherwise exits 2 with `project_not_linked`. `link` resolves the server from `--server`, then `MANUFACT_SERVER`, then the existing link, and the organization from `--org`, then `MANUFACT_ORG`, then the link, then the active organization. `deploy` now reads and writes the link in `.manufact/project.json`; a link in `.mcp-use/cloud/link.json` from an older CLI is moved there automatically.

## 4.5.6-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.5

### Patch Changes

- 7f9027f: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.5-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.4

### Patch Changes

- 3b3910c: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.4-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.3

### Patch Changes

- 5a6f679: Rebuild bundled workspace code and synchronize published internal package metadata.
- 1589353: Upgrade Vite to 8.1.6 to fix development-server file access and bundled launch-editor vulnerabilities. Refresh patched transitive dependencies, including follow-redirects and markdown-it.

## 4.5.3-canary.1

### Patch Changes

- 9ac5e82: Upgrade Vite to 8.1.6 to fix development-server file access and bundled launch-editor vulnerabilities. Refresh patched transitive dependencies, including follow-redirects and markdown-it.

## 4.5.3-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.2

### Patch Changes

- 5426c95: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.2-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.5.1

### Patch Changes

- 8db9382: Revert the `?direct` stylesheet links on `landing.tsx` pages in `mcp-use dev`, which did not fix styles failing to load after reopening a tab.

## 4.5.1-canary.1

### Patch Changes

- 8db9382: Revert the `?direct` stylesheet links on `landing.tsx` pages in `mcp-use dev`, which did not fix styles failing to load after reopening a tab.

## 4.5.1-canary.0

### Patch Changes

- 68c9e91: Fix `landing.tsx` pages in `mcp-use dev` losing their styles or not hydrating after reopening a closed tab or navigating back. The page head now links its stylesheets at their own `?direct` URLs, so the browser no longer caches the stylesheet and the hydration entry's import of it under the same URL.

## 4.5.0

### Minor Changes

- e4ff892: Customize the page a browser sees at the MCP URL with a `landing.tsx` in the MCP root. `mcp-use dev` and `mcp-use build` find it (also under `--mcp-dir`), and `mcp-use start` serves the built page. The page renders on the server and hydrates in the browser. Without `landing.tsx`, the built-in page is served as before.
  - `mcp-use/landing` adds React-free hooks for the page: `useServerInfo()`, `useToolList()`, `usePromptList()`, `useResourceList()` and `useInstallTargets()`, with the `LandingServerInfo`, `InstallTargets` and per-client target types. Server info always ships to the page; each list ships only when a module in the `landing.tsx` import graph imports its hook, and a list hook without its data throws an error that says to import it.
  - `getInstallTargets({ url, name })` returns the Claude Code, Cursor, VS Code, VS Code Insiders, ChatGPT and Manufact Inspector install links and commands, keyed by client, for use outside the server such as on a docs site. The built-in page now builds its links with it.
  - `landing.tsx` can `export const metadata` (`LandingMetadata`: `title`, `description`, `icon`, `image`) to set the page title, meta description, and Open Graph and Twitter tags. Missing fields keep the server defaults.
  - Tailwind classes work in `landing.tsx` with no CSS file, and CSS imports are bundled. In dev, edits use Fast Refresh, creating or deleting `landing.tsx` switches pages live, and a broken edit keeps serving the last working page. Builds honor `MCP_ASSETS_URL` for the page's assets.
  - Every `create-mcp-use-app` template now includes a Tailwind-styled `landing.tsx` similar to the built-in page. The `blank` and `mcp-server` templates add `react`, `react-dom`, `@types/react` and `@types/react-dom`, and every template's `tsconfig.json` typechecks `landing.tsx`.

### Patch Changes

- e4ff892: Install the right `@mcp-use/client` when `mcp-use client` or `mcp-use screenshot` auto-installs it. The CLI looked for its peer range in a package named `mcp-use`, but the code now lives in `@mcp-use/cli`, so every install fell back to `^2.0.0-alpha.0`. It now reads the range declared in `@mcp-use/cli`'s package.json, and the fallback is `^2.0.1`. On Windows, `cmd.exe` also stripped the `^` from the range, so npm and pnpm looked for the unpublished `2.0.0-alpha.0` and the install always failed. Each argument is now quoted and the package manager runs as one command string, which also removes Node's DEP0190 warning. macOS and Linux keep the direct spawn.
- e4ff892: Tailwind fixes for `landing.tsx` pages:
  - The page now sets `data-theme` on `<html>` from the OS color scheme before the first paint and follows OS changes, so `dark:` classes work on the landing page without a theme script. A page that sets `data-theme` itself, for example from a theme toggle, keeps its value.
  - A page whose CSS imports Tailwind itself (`@import "tailwindcss"`, for `@theme`, `@utility` or a custom `dark` variant) now owns Tailwind: the CLI-managed stylesheet is left out, so only the page's copy is compiled and its `dark` variant is the only one.
  - In `mcp-use dev`, the page head links the stylesheets the page imports, so server-rendered markup no longer appears unstyled until the page's JavaScript loads.

- e4ff892: Rebuild bundled workspace code and synchronize published internal package metadata.
- e4ff892: Join Inspector and dev-API paths through a single `basePath` rule so they work when `basePath` is `"/"`. Previously `inspector-route.ts` and `dev-api.ts` interpolated directly and produced `//inspector`, while `views/document.ts` special-cased the root, so `mcp-use start --with-inspector` advertised `/inspector` but only matched `//inspector` and fell through to the MCP handler. `mcp-use dev` now also prints `/inspector` instead of `//inspector`. Nested `basePath` values are unaffected.

## 4.5.0-canary.4

### Patch Changes

- f88a63b: Tailwind fixes for `landing.tsx` pages:
  - The page now sets `data-theme` on `<html>` from the OS color scheme before the first paint and follows OS changes, so `dark:` classes work on the landing page without a theme script. A page that sets `data-theme` itself, for example from a theme toggle, keeps its value.
  - A page whose CSS imports Tailwind itself (`@import "tailwindcss"`, for `@theme`, `@utility` or a custom `dark` variant) now owns Tailwind: the CLI-managed stylesheet is left out, so only the page's copy is compiled and its `dark` variant is the only one.
  - In `mcp-use dev`, the page head links the stylesheets the page imports, so server-rendered markup no longer appears unstyled until the page's JavaScript loads.

## 4.5.0-canary.3

### Minor Changes

- 52d8d99: Customize the page a browser sees at the MCP URL with a `landing.tsx` in the MCP root. `mcp-use dev` and `mcp-use build` find it (also under `--mcp-dir`), and `mcp-use start` serves the built page. The page renders on the server and hydrates in the browser. Without `landing.tsx`, the built-in page is served as before.
  - `mcp-use/landing` adds React-free hooks for the page: `useServerInfo()`, `useToolList()`, `usePromptList()`, `useResourceList()` and `useInstallTargets()`, with the `LandingServerInfo`, `InstallTargets` and per-client target types. Server info always ships to the page; each list ships only when a module in the `landing.tsx` import graph imports its hook, and a list hook without its data throws an error that says to import it.
  - `getInstallTargets({ url, name })` returns the Claude Code, Cursor, VS Code, VS Code Insiders, ChatGPT and Manufact Inspector install links and commands, keyed by client, for use outside the server such as on a docs site. The built-in page now builds its links with it.
  - `landing.tsx` can `export const metadata` (`LandingMetadata`: `title`, `description`, `icon`, `image`) to set the page title, meta description, and Open Graph and Twitter tags. Missing fields keep the server defaults.
  - Tailwind classes work in `landing.tsx` with no CSS file, and CSS imports are bundled. In dev, edits use Fast Refresh, creating or deleting `landing.tsx` switches pages live, and a broken edit keeps serving the last working page. Builds honor `MCP_ASSETS_URL` for the page's assets.
  - Every `create-mcp-use-app` template now includes a Tailwind-styled `landing.tsx` similar to the built-in page. The `blank` and `mcp-server` templates add `react`, `react-dom`, `@types/react` and `@types/react-dom`, and every template's `tsconfig.json` typechecks `landing.tsx`.

## 4.4.2-canary.2

### Patch Changes

- 7ff7174: Join Inspector and dev-API paths through a single `basePath` rule so they work when `basePath` is `"/"`. Previously `inspector-route.ts` and `dev-api.ts` interpolated directly and produced `//inspector`, while `views/document.ts` special-cased the root, so `mcp-use start --with-inspector` advertised `/inspector` but only matched `//inspector` and fell through to the MCP handler. `mcp-use dev` now also prints `/inspector` instead of `//inspector`. Nested `basePath` values are unaffected.

## 4.4.2-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.4.2-canary.0

### Patch Changes

- bea1265: Install the right `@mcp-use/client` when `mcp-use client` or `mcp-use screenshot` auto-installs it. The CLI looked for its peer range in a package named `mcp-use`, but the code now lives in `@mcp-use/cli`, so every install fell back to `^2.0.0-alpha.0`. It now reads the range declared in `@mcp-use/cli`'s package.json, and the fallback is `^2.0.1`. On Windows, `cmd.exe` also stripped the `^` from the range, so npm and pnpm looked for the unpublished `2.0.0-alpha.0` and the install always failed. Each argument is now quoted and the package manager runs as one command string, which also removes Node's DEP0190 warning. macOS and Linux keep the direct spawn.

## 4.4.1

### Patch Changes

- 96b6aa5: Rebuild bundled workspace code and synchronize published internal package metadata.
- 96b6aa5: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.4.1-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.4.1-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.4.0

### Minor Changes

- aa78231: Apply `.gitignore` rules by default when packaging projects for managed deployments (`mcp-use deploy --no-github`), supporting standard ignore semantics including wildcards, directory rules, and negation while preserving baseline cloud exclusions.

### Patch Changes

- aa78231: `mcp-use build` no longer needs the server's runtime secrets. The build evaluates the entry with `MCP_USE_PHASE=build`, and the new `isBuilding()` export of `mcp-use` lets module-scope code skip reading secrets or connecting to a database while building.

  `mcp-use build` also exits when the build finishes. Before, an entry that opened a connection at module scope, such as a Redis client, kept the build process running after it had printed its result. A failed build or dev start also prints the cause of a refused connection, which it used to print as an empty line.

- aa78231: `mcp-use build` now builds for production when `NODE_ENV` is unset. Before, the dev server that evaluates the entry set `NODE_ENV=development` for the rest of the build, so views shipped React's development build, and server-side JSX compiled to `jsxDEV`, which fails under `mcp-use start`. The entry is therefore also evaluated with `NODE_ENV=production` during the build.
- aa78231: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.4.0-canary.2

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.4.0-canary.1

### Patch Changes

- 3e9bc30: `mcp-use build` no longer needs the server's runtime secrets. The build evaluates the entry with `MCP_USE_PHASE=build`, and the new `isBuilding()` export of `mcp-use` lets module-scope code skip reading secrets or connecting to a database while building.

  `mcp-use build` also exits when the build finishes. Before, an entry that opened a connection at module scope, such as a Redis client, kept the build process running after it had printed its result. A failed build or dev start also prints the cause of a refused connection, which it used to print as an empty line.

- 3e9bc30: `mcp-use build` now builds for production when `NODE_ENV` is unset. Before, the dev server that evaluates the entry set `NODE_ENV=development` for the rest of the build, so views shipped React's development build, and server-side JSX compiled to `jsxDEV`, which fails under `mcp-use start`. The entry is therefore also evaluated with `NODE_ENV=production` during the build.

## 4.4.0-canary.0

### Minor Changes

- 884521e: Apply `.gitignore` rules by default when packaging projects for managed deployments (`mcp-use deploy --no-github`), supporting standard ignore semantics including wildcards, directory rules, and negation while preserving baseline cloud exclusions.

## 4.3.3

### Patch Changes

- b49c5f0: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.3.3-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.3.2

### Patch Changes

- ad6ce34: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.3.2-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.3.1

### Patch Changes

- 6bf3a79: Fix deployment dashboard links to use the selected organization slug and server ID for managed uploads and GitHub deployments. Leave the link unavailable when an organization has no slug instead of returning an invalid route.
- 6bf3a79: Rebuild bundled workspace code and synchronize published internal package metadata.
- 6bf3a79: Rebuild bundled workspace code and synchronize published internal package metadata.
- 6bf3a79: `mcp-use deploy` now verifies that a Git remote is actually hosted on `github.com` before treating it as a GitHub repository. Non-GitHub hosts that contain `github.com` in their hostname or path are rejected instead of being mapped to an unrelated GitHub repository. Only explicit HTTP(S), SSH, Git, or SCP-style GitHub remotes with the original owner/repo path shape are accepted.

## 4.3.1-canary.3

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.3.1-canary.2

### Patch Changes

- 45bc353: `mcp-use deploy` now verifies that a Git remote is actually hosted on `github.com` before treating it as a GitHub repository. Non-GitHub hosts that contain `github.com` in their hostname or path are rejected instead of being mapped to an unrelated GitHub repository. Only explicit HTTP(S), SSH, Git, or SCP-style GitHub remotes with the original owner/repo path shape are accepted.

## 4.3.1-canary.1

### Patch Changes

- 4d93a2e: Fix deployment dashboard links to use the selected organization slug and server ID for managed uploads and GitHub deployments. Leave the link unavailable when an organization has no slug instead of returning an invalid route.

## 4.3.1-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.3.0

### Minor Changes

- 24bf7b0: Capture the frontend named viewConfig export in development and production view manifests. Emit supported display modes and the optional initial ChatGPT display preference on served HTML resource metadata, with preference validation. OpenAI resource metadata advertises the inline/fullscreen subset while MCP Apps capabilities preserve support for other hosts, including pip.

### Patch Changes

- 24bf7b0: Activate native delivery only for committed hook consumers, limit image inputs to 10 MiB of decoded bytes, and keep development diagnostics free of content-derived hashes and duplicate HMR forwarding.

  Add useModelContext for keyed native text, image, resource-link, and embedded-resource attachments, with automatic activation and internal capability checks. Named content types expose friendly presentation on both input and restored output; image inputs accept public-asset source paths or native base64 bytes, and text thumbnails share Image's public-path resolution. Pending image preparation is cancelled by replacement, removal, or clear without restoring stale evidence. Definite delivery failures retain selection for the next valid mutation, while uncertain writes remain blocked without a public retry control. Legacy-only views retain their transport; native activation preserves visible projections and rejects unsafe handoff from model-visible widget persistence.

  Pre-bundle the model-context schema dependency during view development so cold iframe startup does not trigger a full reload.

- 24bf7b0: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

## 4.3.0-canary.1

### Patch Changes

- df6440c: Update the official MCP client, core, and server SDKs to 2.3.1 and MCP Apps to 2.0.3. Preserve the server response-detection patch and update the legacy SDK used by agent test servers to 1.32.1.

  The upstream HTTP and OAuth helpers now restrict redirects. On Node, only same-origin redirects that preserve the request method are followed. Browsers reject all redirects by default, including same-origin redirects. Configure endpoints with their final URL; mcp-use's HTTP connector does not expose the upstream `redirectPolicy` option. Existing issuer-bound OAuth storage and standard error causes remain supported.

## 4.3.0-canary.0

### Minor Changes

- ab53ccd: Capture the frontend named viewConfig export in development and production view manifests. Emit supported display modes and the optional initial ChatGPT display preference on served HTML resource metadata, with preference validation. OpenAI resource metadata advertises the inline/fullscreen subset while MCP Apps capabilities preserve support for other hosts, including pip.

### Patch Changes

- ef495f6: Activate native delivery only for committed hook consumers, limit image inputs to 10 MiB of decoded bytes, and keep development diagnostics free of content-derived hashes and duplicate HMR forwarding.

  Add useModelContext for keyed native text, image, resource-link, and embedded-resource attachments, with automatic activation and internal capability checks. Named content types expose friendly presentation on both input and restored output; image inputs accept public-asset source paths or native base64 bytes, and text thumbnails share Image's public-path resolution. Pending image preparation is cancelled by replacement, removal, or clear without restoring stale evidence. Definite delivery failures retain selection for the next valid mutation, while uncertain writes remain blocked without a public retry control. Legacy-only views retain their transport; native activation preserves visible projections and rejects unsafe handoff from model-visible widget persistence.

  Pre-bundle the model-context schema dependency during view development so cold iframe startup does not trigger a full reload.

## 4.2.1

### Patch Changes

- 8dc3750: fix(cli): keep `:=` inside a plain `key=value` tool or prompt argument instead of splitting the key there, so `code="x := 1"` is sent as a string
- 8dc3750: On Windows, `mcp-use screenshot` now finds Microsoft Edge, which ships with Windows, Chrome installed under `Program Files (x86)`, and Brave. It used to check only two Chrome locations, so it failed with `chrome_not_found` on machines without them even though the error message lists Edge and Brave.

## 4.2.1-canary.1

### Patch Changes

- f44450c: On Windows, `mcp-use screenshot` now finds Microsoft Edge, which ships with Windows, Chrome installed under `Program Files (x86)`, and Brave. It used to check only two Chrome locations, so it failed with `chrome_not_found` on machines without them even though the error message lists Edge and Brave.

## 4.2.1-canary.0

### Patch Changes

- 0e240fc: fix(cli): keep `:=` inside a plain `key=value` tool or prompt argument instead of splitting the key there, so `code="x := 1"` is sent as a string

## 4.2.0

### Minor Changes

- cdf2cc6: Reject an inline value on boolean CLI switches instead of silently discarding it. `mcp-use dev --tunnel=false` previously parsed as `--tunnel` and opened a public tunnel; it now fails with `--tunnel does not take a value`. The same applies to `--no-open`, `--no-inspector`, `--with-inspector`, `--source-maps`, `--inline`, `--help`, and `--version`. Flags that take a value continue to accept both `--flag value` and `--flag=value`.

### Patch Changes

- cdf2cc6: Route `mcp-use servers env --help` and related flags to the `servers env` command help instead of the root servers help.
- cdf2cc6: Rebuild bundled workspace code and synchronize published internal package metadata.
- cdf2cc6: Rebuild bundled workspace code and synchronize published internal package metadata.
- cdf2cc6: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.2.0-canary.4

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.2.0-canary.3

### Minor Changes

- cc3ec31: Reject an inline value on boolean CLI switches instead of silently discarding it. `mcp-use dev --tunnel=false` previously parsed as `--tunnel` and opened a public tunnel; it now fails with `--tunnel does not take a value`. The same applies to `--no-open`, `--no-inspector`, `--with-inspector`, `--source-maps`, `--inline`, `--help`, and `--version`. Flags that take a value continue to accept both `--flag value` and `--flag=value`.

## 4.1.18-canary.2

### Patch Changes

- edf4bb4: Route `mcp-use servers env --help` and related flags to the `servers env` command help instead of the root servers help.

## 4.1.18-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.18-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.17

### Patch Changes

- 7d71ef7: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.17-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.16

### Patch Changes

- 3640505: Reject screenshot dimensions that Chrome cannot use.

## 4.1.16-canary.0

### Patch Changes

- 7eb0466: Reject screenshot dimensions that Chrome cannot use.

## 4.1.15

### Patch Changes

- 4866186: Resolve the organization in `mcp-use whoami` the same way `org current` and every `servers`/`deployments` command already do, by falling back to the account default when the local config has no explicit selection. Authenticating with `MCP_USE_API_KEY` without running `mcp-use login` previously made `whoami` report `organization: null` while the rest of the CLI read and mutated that organization's resources.
- 4866186: Trim `skills.directory` before resolving it. The blank check already tested the trimmed value, but the untrimmed string was passed to `resolve`, so `skills: { directory: " skills" }` resolved to a sibling directory with a leading space and no skills were discovered.
- 4866186: Rebuild bundled workspace code and synchronize published internal package metadata.
- 4866186: Add `mcp-use/vite`, `mcp-use/tanstack-start` and `mcp-use/tanstack-start/vite` for mounting MCP servers in TanStack React Start. A dedicated MCP Vite environment reloads server code and skill/view registrations, while views share the application's browser environment for React Fast Refresh and CSS HMR. Successful server updates interrupt old requests; invalid edits retain the previous handler.

  Production builds compile views in a separate environment and embed assets and skills into the deployable server output. The route adapter uses `createTanStackStartHandler()` without importing the authored server. Configure React, CSS and aliases in the main Vite config; the previous `viewsConfig` option is no longer supported. Include a Node/Nitro example and browser checks for development HMR and source-free production deployments.

  Validate the compiled MCP server with the host's production Vite configuration, preserving custom defines, build plugins, aliases and mode-specific environment values.

## 4.1.15-canary.2

### Patch Changes

- 3e8a1d6: Resolve the organization in `mcp-use whoami` the same way `org current` and every `servers`/`deployments` command already do, by falling back to the account default when the local config has no explicit selection. Authenticating with `MCP_USE_API_KEY` without running `mcp-use login` previously made `whoami` report `organization: null` while the rest of the CLI read and mutated that organization's resources.
- 01dedad: Trim `skills.directory` before resolving it. The blank check already tested the trimmed value, but the untrimmed string was passed to `resolve`, so `skills: { directory: " skills" }` resolved to a sibling directory with a leading space and no skills were discovered.

## 4.1.15-canary.1

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.15-canary.0

### Patch Changes

- 02196f8: Add `mcp-use/vite`, `mcp-use/tanstack-start` and `mcp-use/tanstack-start/vite` for mounting MCP servers in TanStack React Start. A dedicated MCP Vite environment reloads server code and skill/view registrations, while views share the application's browser environment for React Fast Refresh and CSS HMR. Successful server updates interrupt old requests; invalid edits retain the previous handler.

  Production builds compile views in a separate environment and embed assets and skills into the deployable server output. The route adapter uses `createTanStackStartHandler()` without importing the authored server. Configure React, CSS and aliases in the main Vite config; the previous `viewsConfig` option is no longer supported. Include a Node/Nitro example and browser checks for development HMR and source-free production deployments.

  Validate the compiled MCP server with the host's production Vite configuration, preserving custom defines, build plugins, aliases and mode-specific environment values.

## 4.1.14

### Patch Changes

- 46cc2cf: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.14-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.13

### Patch Changes

- b1bda25: Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.13-canary.0

### Patch Changes

- Rebuild bundled workspace code and synchronize published internal package metadata.

## 4.1.12

### Patch Changes

- 485c79c: Report a malformed JSON argument to `client` and `screenshot` as a usage error instead of letting the engine's `SyntaxError` escape. A bad `{...}` or `key:=<json>` value exited 1 with a bare parser message and no indication of which argument was wrong, while every other grammar mistake in the same parser exits 2.
- 485c79c: Document that `--secret` must be passed on every `servers env set` write, including updates and rotations, and say so in the success message when a value is stored write-only
- 485c79c: Fix `servers list` reporting a bad `--limit` or `--skip` as `Not logged in.` when signed out. Pagination was validated after the cloud client was created, so an invalid page size surfaced as an operational failure with exit 1 instead of the usage error with exit 2 that `deployments list` already returns for the same input.

## 4.1.12-canary.3

### Patch Changes

- b86bf80: Fix `servers list` reporting a bad `--limit` or `--skip` as `Not logged in.` when signed out. Pagination was validated after the cloud client was created, so an invalid page size surfaced as an operational failure with exit 1 instead of the usage error with exit 2 that `deployments list` already returns for the same input.

## 4.1.12-canary.2

### Patch Changes

- d6614ff: Report a malformed JSON argument to `client` and `screenshot` as a usage error instead of letting the engine's `SyntaxError` escape. A bad `{...}` or `key:=<json>` value exited 1 with a bare parser message and no indication of which argument was wrong, while every other grammar mistake in the same parser exits 2.

## 4.1.12-canary.1

### Patch Changes

- 290d7c4: Document that `--secret` must be passed on every `servers env set` write, including updates and rotations, and say so in the success message when a value is stored write-only

## 4.1.12-canary.0

### Patch Changes

- @mcp-use/inspector@20.3.8-canary.0

## 4.1.11

### Patch Changes

- 73aecd4: Fix two delete commands reporting success for targets that do not exist. `servers env unset` printed `Deleted <key>.` and exited 0 when no variable matched the key and branch, and `client remove` printed `Removed <name>.` for a name that was never saved. Both now fail instead of hiding a typo or a mismatched `--branch` behind a successful-looking result.

## 4.1.11-canary.0

### Patch Changes

- bdeecac: Fix two delete commands reporting success for targets that do not exist. `servers env unset` printed `Deleted <key>.` and exited 0 when no variable matched the key and branch, and `client remove` printed `Removed <name>.` for a name that was never saved. Both now fail instead of hiding a typo or a mismatched `--branch` behind a successful-looking result.
  - @mcp-use/inspector@20.3.7-canary.0

## 4.1.10

## 4.1.10-canary.0

### Patch Changes

- @mcp-use/inspector@20.3.5-canary.0

## 4.1.9

### Patch Changes

- 32da345: `mcp-use screenshot` now fails with a stable `view_load_failed` code instead of writing a PNG when the MCP App itself fails to initialize (a bad resource, a sandbox connect failure, or an initialize-handshake failure). This is baseline behavior, not opt-in. `console.error` calls, uncaught errors, and unhandled rejections a widget logs after it has successfully initialized continue to be ignored, since those are frequently recoverable and treating them as failures would create false positives.

## 4.1.9-canary.0

### Patch Changes

- 44b15ca: `mcp-use screenshot` now fails with a stable `view_load_failed` code instead of writing a PNG when the MCP App itself fails to initialize (a bad resource, a sandbox connect failure, or an initialize-handshake failure). This is baseline behavior, not opt-in. `console.error` calls, uncaught errors, and unhandled rejections a widget logs after it has successfully initialized continue to be ignored, since those are frequently recoverable and treating them as failures would create false positives.

## 4.1.8

### Patch Changes

- 82772dc: Consolidate MCP request logging into one record and label colocated dev server and Inspector logs.
- 82772dc: Use Vite's native file watching on Windows instead of forcing 100ms polling. Polling delays the watcher's initial scan, which can swallow an edit made during startup so no change event is ever emitted.

## 4.1.8-canary.2

### Patch Changes

- 0637059: Consolidate MCP request logging into one record and label colocated dev server and Inspector logs.

## 4.1.8-canary.1

### Patch Changes

- eef6f8a: Use Vite's native file watching on Windows instead of forcing 100ms polling. Polling delays the watcher's initial scan, which can swallow an edit made during startup so no change event is ever emitted.

## 4.1.8-canary.0

### Patch Changes

- @mcp-use/inspector@20.3.3-canary.0

## 4.1.7

### Patch Changes

- f2f4fdb: Stop loading the React plugin in the binding-validation server. The server performs build-time binding validation and does not need JSX transformation; loading the plugin caused Vite to add `react`, `react-dom` and the JSX runtimes to `optimizeDeps`, where they may be unresolved in projects without React dependencies. A fresh `mcp-server`, `blank` or `starter` project no longer prints four "Failed to resolve dependency" warnings on its first build.

## 4.1.7-canary.1

### Patch Changes

- 874f3ad: Stop loading the React plugin in the binding-validation server. The server performs build-time binding validation and does not need JSX transformation; loading the plugin caused Vite to add `react`, `react-dom` and the JSX runtimes to `optimizeDeps`, where they may be unresolved in projects without React dependencies. A fresh `mcp-server`, `blank` or `starter` project no longer prints four "Failed to resolve dependency" warnings on its first build.

## 4.1.7-canary.0

### Patch Changes

- @mcp-use/inspector@20.3.2-canary.0

## 4.1.6

## 4.1.6-canary.0

### Patch Changes

- @mcp-use/inspector@20.3.1-canary.0

## 4.1.5

## 4.1.5-canary.0

### Patch Changes

- @mcp-use/inspector@20.2.4-canary.0

## 4.1.4

## 4.1.4-canary.0

### Patch Changes

- @mcp-use/inspector@20.2.2-canary.0

## 4.1.3

## 4.1.3-canary.0

### Patch Changes

- @mcp-use/inspector@20.2.1-canary.0

## 4.1.2

### Patch Changes

- 4104309: Route Vite assets and HMR through the configured public MCP origin when the development server runs behind a remote sandbox or proxy.
- 4104309: Pre-bundle the non-React MCP Apps view runtime dependencies so cold dev views finish mounting instead of entering a Vite full-reload loop before HMR can take over.
- 4104309: Drop four exports that nothing imports, and declare the `jsdom` devDependency the inspector tool-execution test already relies on through its `@vitest-environment jsdom` pragma. The dropped exports are used only inside their own modules, so this is not a change to any reachable API.
- 4104309: Ignore Vibe's managed dev-server log in Vite's file watcher so operational log writes do not trigger endless full reloads instead of view HMR.
- 4104309: Restore embedded MCP App rendering in Vibe and preserve React state during remote view HMR updates.
- 4104309: Pre-bundle Zod for dev views so the published MCP Apps starter does not enter a Vite full-reload loop while its protocol runtime initializes.

## 4.1.2-canary.5

### Patch Changes

- 1a277b1: Drop four exports that nothing imports, and declare the `jsdom` devDependency the inspector tool-execution test already relies on through its `@vitest-environment jsdom` pragma. The dropped exports are used only inside their own modules, so this is not a change to any reachable API.

## 4.1.2-canary.4

### Patch Changes

- 6ec7f98: Ignore Vibe's managed dev-server log in Vite's file watcher so operational log writes do not trigger endless full reloads instead of view HMR.

## 4.1.2-canary.3

### Patch Changes

- 8c731fe: Pre-bundle Zod for dev views so the published MCP Apps starter does not enter a Vite full-reload loop while its protocol runtime initializes.

## 4.1.2-canary.2

### Patch Changes

- a0782ad: Pre-bundle the non-React MCP Apps view runtime dependencies so cold dev views finish mounting instead of entering a Vite full-reload loop before HMR can take over.

## 4.1.2-canary.1

### Patch Changes

- 0ecca60: Route Vite assets and HMR through the configured public MCP origin when the development server runs behind a remote sandbox or proxy.

## 4.1.2-canary.0

### Patch Changes

- a8de03d: Restore embedded MCP App rendering in Vibe and preserve React state during remote view HMR updates.

## 4.1.1

### Patch Changes

- e17cd7b: Detect mixed-auth MCP servers without blocking anonymous connections, expose optional authentication in React, the CLI, and the Inspector, resume protected operations through the official SDK OAuth flow, and preserve multiple Set-Cookie headers through the Node bridge for colocated OAuth servers.
- e17cd7b: Disable reverse-proxy buffering for open-ended MCP SSE responses so v2 subscription acknowledgements reach clients immediately, and move optional mixed-auth discovery off the connection readiness path while preserving asynchronous React updates and CLI reporting.
- e17cd7b: Recover mixed-auth metadata discovery after transient failures, preserve ready React connections when optional token projection fails, report authenticated state after challenged OAuth, correct CLI login recovery, suppress failure results for user-cancelled Inspector tools, and keep the mixed-OAuth example's authorization guard aligned with MCP JSON parsing.

## 4.1.1-canary.1

### Patch Changes

- c5262c9: Disable reverse-proxy buffering for open-ended MCP SSE responses so v2 subscription acknowledgements reach clients immediately, and move optional mixed-auth discovery off the connection readiness path while preserving asynchronous React updates and CLI reporting.

## 4.1.1-canary.0

### Patch Changes

- 1c3e40b: Detect mixed-auth MCP servers without blocking anonymous connections, expose optional authentication in React, the CLI, and the Inspector, resume protected operations through the official SDK OAuth flow, and preserve multiple Set-Cookie headers through the Node bridge for colocated OAuth servers.

## 4.1.0

### Minor Changes

- 6911124: Add experimental server authoring support for Skills over MCP with automatic
  `skills/` discovery, explicit disable and directory configuration, SEP-2640
  resource methods, development reloads, and build-time embedding.

### Patch Changes

- e0ac78e: Move the CLI implementation and its tests into `@mcp-use/cli` while preserving the existing `mcp-use` command and server API.
- 668a312: Publish the authenticated WebSocket tunnel client as a standalone package and
  bundle the same implementation into `mcp-use dev/start --tunnel`. This removes
  native tunnel binaries and adds bounded HTTP, streaming, MCP JSON-RPC, and
  public WebSocket forwarding without adding a runtime dependency to `mcp-use`.
- 06ec118: Use cross-platform filesystem paths for private CLI state, view discovery, and
  public asset tests so the CLI build and test suite work on Windows.
- 42fe287: Allow production `start --tunnel` traffic through localhost Host validation while preserving the public forwarded origin.
- c94028c: Make `mcp-use dev` reconcile server and V2 view changes as coherent project generations. Reload candidates now use immutable view snapshots, and stale candidates cannot replace the active handler, publish catalog changes, or report superseded failures.
- 1f7df2a: Keep widget-declared CSPs restrictive by default and make clean release installs resolve a single compatible build-tool dependency graph.
- e41076f: Improve Skills over MCP discovery in Inspector and omit invalid skills from fresh development snapshots.

## 4.1.0-canary.8

### Patch Changes

- 42fe287: Allow production `start --tunnel` traffic through localhost Host validation while preserving the public forwarded origin.

## 4.1.0-canary.7

### Patch Changes

- 1f7df2a: Keep widget-declared CSPs restrictive by default and make clean release installs resolve a single compatible build-tool dependency graph.

## 4.1.0-canary.6

### Minor Changes

- 6911124: Add experimental server authoring support for Skills over MCP with automatic
  `skills/` discovery, explicit disable and directory configuration, SEP-2640
  resource methods, development reloads, and build-time embedding.

### Patch Changes

- e0ac78e: Move the CLI implementation and its tests into `@mcp-use/cli` while preserving the existing `mcp-use` command and server API.
- 668a312: Publish the authenticated WebSocket tunnel client as a standalone package and
  bundle the same implementation into `mcp-use dev/start --tunnel`. This removes
  native tunnel binaries and adds bounded HTTP, streaming, MCP JSON-RPC, and
  public WebSocket forwarding without adding a runtime dependency to `mcp-use`.
- 06ec118: Use cross-platform filesystem paths for private CLI state, view discovery, and
  public asset tests so the CLI build and test suite work on Windows.
- c94028c: Make `mcp-use dev` reconcile server and V2 view changes as coherent project generations. Reload candidates now use immutable view snapshots, and stale candidates cannot replace the active handler, publish catalog changes, or report superseded failures.
- e41076f: Improve Skills over MCP discovery in Inspector and omit invalid skills from fresh development snapshots.

## 5.0.0-canary.7

### Patch Changes

- e41076f: Improve Skills over MCP discovery in Inspector and omit invalid skills from fresh development snapshots.

## 5.0.0-canary.6

### Minor Changes

- 6911124: Add experimental server authoring support for Skills over MCP with automatic
  `skills/` discovery, explicit disable and directory configuration, SEP-2640
  resource methods, development reloads, and build-time embedding.

### Patch Changes

- Updated dependencies [819ef5b]
- Updated dependencies [2daf9c9]
  - @mcp-use/client@2.1.0-canary.3
  - @mcp-use/inspector@21.0.0-canary.7

## 4.0.2-canary.5

### Patch Changes

- 06ec118: Use cross-platform filesystem paths for private CLI state, view discovery, and
  public asset tests so the CLI build and test suite work on Windows.

## 4.0.2-canary.4

### Patch Changes

- c94028c: Make `mcp-use dev` reconcile server and V2 view changes as coherent project generations. Reload candidates now use immutable view snapshots, and stale candidates cannot replace the active handler, publish catalog changes, or report superseded failures.

## 4.0.2-canary.3

### Patch Changes

- 668a312: Publish the authenticated WebSocket tunnel client as a standalone package and
  bundle the same implementation into `mcp-use dev/start --tunnel`. This removes
  native tunnel binaries and adds bounded HTTP, streaming, MCP JSON-RPC, and
  public WebSocket forwarding without adding a runtime dependency to `mcp-use`.

## 4.0.2-canary.2

### Patch Changes

- e0ac78e: Move the CLI implementation and its tests into `@mcp-use/cli` while preserving the existing `mcp-use` command and server API.

## 4.0.2-canary.1

### Patch Changes

- Updated dependencies
  - @mcp-use/inspector@20.0.5-canary.0

## 4.0.2-canary.0

### Patch Changes

- Updated dependencies [52f535c]
  - @mcp-use/client@2.0.2-canary.0
  - @mcp-use/inspector@20.0.2-canary.0

## 4.0.1

### Patch Changes

- 33e30cb: fix(cli): accept package-manager argument forwarding across commands

## 4.0.1-canary.2

### Patch Changes

- Updated dependencies [4ea75fd]
  - @mcp-use/client@2.0.1-canary.0

## 4.0.1-canary.1

### Patch Changes

- b4abd43: fix(cli): accept package-manager argument forwarding across commands

## 4.0.1-canary.0

### Patch Changes

- @mcp-use/inspector@20.0.1-canary.0

## 4.0.0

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

- e53c958: Add `mcp-use login --device-code <code>` for securely redeeming short-lived, pre-approved device codes in non-interactive onboarding flows.
- c991412: Remove the `mcp-use skills` command from the CLI. Coding-agent skills remain
  available through the `create-mcp-use-app` setup flow.
- 8259292: Add `mcp-use start --tunnel` for production builds. The command waits for the server to bind, tunnels the actual port, prints the public MCP URL, reuses saved tunnel state, and releases the tunnel during startup failure or graceful shutdown. It composes with `--host` and `--with-inspector` while keeping tunnel code out of ordinary production startup.
- 192d193: Require `useCallTool("name")` names to resolve to exported server `ToolRef`
  values once `mcp-env.d.ts` registers the server entry. Add
  `useDynamicTool<Args, Result>("name")` as the explicit escape hatch for tools
  registered from runtime data, loops, or OpenAPI documents.

  Add `mcp-use typecheck`, which refreshes the managed `mcp-env.d.ts` entry
  bridge and then invokes the project's local TypeScript compiler with
  `--noEmit`. New projects scaffold the declaration and use this command in
  their `typecheck` script.

### Patch Changes

- 8456b15: Keep `mcp-use/react` out of Vite's dependency bundle while explicitly optimizing its CommonJS React dependencies, and apply React deduplication at the dev server's final config layer. This makes dependency and view imports share one React dispatcher.
- e451e20: Bundle the Vite and Tailwind build pipeline in the CLI so generated projects do not need build-tool dependencies.
- 54567d5: Keep managed views on one deduplicated React runtime and configure Zod's supported jitless mode before view dependencies evaluate. This prevents invalid hook calls in development and removes the caught `eval` CSP violation without weakening the view sandbox policy.
- b5151b5: Fix CLI package verification on Windows by converting the package file URL to a native path before scanning `dist`.
- a4c9c35: Install the Vite and Tailwind build pipeline with the CLI while keeping generated project manifests free of build-tool dependencies.
- 9eb99e4: Allow tool-only servers to build and run without a views directory or React
  view component.

  `mcp-use build` and `mcp-use dev` now prime and validate an empty view registry,
  log when the views directory is not configured, and preserve the precise
  view-binding error when a tool references a view that does not exist.

- a3edf35: Provide Vite client types through `mcp-use` so generated projects can import CSS, SVG, and other supported assets without maintaining custom declarations or depending directly on Vite.
- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- 4b9e621: improve cli ux
- c1c6c2b: Publish the optimized standalone Inspector and CLI packaging: ordinary mcp-use installs avoid the Inspector UI dependency graph, while Inspector, client tooling, and production opt-ins remain available on demand.
- 1a9b6fb: Correct framework and standalone CLI version reporting, and harden the packaged edge, start, dependency, and clean-install boundaries.
- 50df3a1: Refresh scaffold and example dependency pins: TypeScript `^7.0.2` (stable, replaces `7.0.1-rc`) and React `^19.2.7`.

## 4.0.0-beta.15

### Patch Changes

- 4b9e621: improve cli ux

## 4.0.0-beta.14

### Patch Changes

- 8456b15: Keep `mcp-use/react` out of Vite's dependency bundle while explicitly optimizing its CommonJS React dependencies, and apply React deduplication at the dev server's final config layer. This makes dependency and view imports share one React dispatcher.

## 4.0.0-beta.13

### Patch Changes

- 54567d5: Keep managed views on one deduplicated React runtime and configure Zod's supported jitless mode before view dependencies evaluate. This prevents invalid hook calls in development and removes the caught `eval` CSP violation without weakening the view sandbox policy.

## 4.0.0-beta.12

### Patch Changes

- 9eb99e4: Allow tool-only servers to build and run without a views directory or React
  view component.

  `mcp-use build` and `mcp-use dev` now prime and validate an empty view registry,
  log when the views directory is not configured, and preserve the precise
  view-binding error when a tool references a view that does not exist.

## 4.0.0-beta.11

### Patch Changes

- a3edf35: Provide Vite client types through `mcp-use` so generated projects can import CSS, SVG, and other supported assets without maintaining custom declarations or depending directly on Vite.

## 4.0.0-beta.10

### Minor Changes

- e53c958: Add `mcp-use login --device-code <code>` for securely redeeming short-lived, pre-approved device codes in non-interactive onboarding flows.

## 4.0.0-beta.9

### Minor Changes

- c991412: Remove the `mcp-use skills` command from the CLI. Coding-agent skills remain
  available through the `create-mcp-use-app` setup flow.

## 4.0.0-beta.8

### Patch Changes

- 1a9b6fb: Correct framework and standalone CLI version reporting, and harden the packaged edge, start, dependency, and clean-install boundaries.

## 4.0.0-beta.7

### Patch Changes

- b5151b5: Fix CLI package verification on Windows by converting the package file URL to a native path before scanning `dist`.

## 4.0.0-beta.6

### Minor Changes

- 8259292: Add `mcp-use start --tunnel` for production builds. The command waits for the server to bind, tunnels the actual port, prints the public MCP URL, reuses saved tunnel state, and releases the tunnel during startup failure or graceful shutdown. It composes with `--host` and `--with-inspector` while keeping tunnel code out of ordinary production startup.

## 4.0.0-beta.5

### Minor Changes

- 192d193: Require `useCallTool("name")` names to resolve to exported server `ToolRef`
  values once `mcp-env.d.ts` registers the server entry. Add
  `useDynamicTool<Args, Result>("name")` as the explicit escape hatch for tools
  registered from runtime data, loops, or OpenAPI documents.

  Add `mcp-use typecheck`, which refreshes the managed `mcp-env.d.ts` entry
  bridge and then invokes the project's local TypeScript compiler with
  `--noEmit`. New projects scaffold the declaration and use this command in
  their `typecheck` script.

## 4.0.0-beta.4

### Patch Changes

- a4c9c35: Install the Vite and Tailwind build pipeline with the CLI while keeping generated project manifests free of build-tool dependencies.

## 4.0.0-beta.3

### Patch Changes

- e451e20: Bundle the Vite and Tailwind build pipeline in the CLI so generated projects do not need build-tool dependencies.

## 4.0.0-beta.2

### Patch Changes

- c1c6c2b: Publish the optimized standalone Inspector and CLI packaging: ordinary mcp-use installs avoid the Inspector UI dependency graph, while Inspector, client tooling, and production opt-ins remain available on demand.

## 4.0.0-beta.1

### Patch Changes

- b47e268: Raise the Node.js engine floor from `>=20.19.0` to `>=22.13.0` across published packages, scaffolds, examples, CI, Docker, and esbuild/tsup build targets. Use `@types/node` `^22.13.0`. Required for pnpm 11.13 in GitHub Actions and unblocks the beta release workflow.
- 1579839: Raise the Node.js engine floor to `>=22.22.2` (post–March 2026 security release) and pin CI to Node 22.23.1 so trusted npm 12 publishing works.
- 50df3a1: Refresh scaffold and example dependency pins: TypeScript `^7.0.2` (stable, replaces `7.0.1-rc`) and React `^19.2.7`.
- Updated dependencies [4810321]
- Updated dependencies [b47e268]
- Updated dependencies [1579839]
- Updated dependencies [50df3a1]
  - mcp-use@2.0.0-beta.12

## 4.0.0-beta.0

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

- Updated dependencies [a9ba017]
- Updated dependencies [b4c192e]
- Updated dependencies [0d9dd27]
  - mcp-use@2.0.0-beta.0
