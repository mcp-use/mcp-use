# manufact

The `manufact` command-line interface for Manufact Cloud, built with
[Effect](https://effect.website) and [Bun](https://bun.sh).

It is a new CLI, separate from `@mcp-use/cli`, and starts small: logging in,
organizations, and deployments. The package is private and not published yet.

## Commands

```text
manufact login                    Log in to Manufact Cloud in your browser
manufact logout                   Revoke the CLI's API key and delete the stored login
manufact whoami                   Show the account the CLI is logged in as
manufact orgs list                List your organizations
manufact orgs switch [org]        Change the organization commands use by default
manufact deployments list         List an organization's deployments, newest first
manufact deployments inspect <id> Show a deployment; --wait waits for its build
manufact deployments promote <id> Make a deployment its server's active deployment
manufact deployments delete <id>  Delete a deployment (asks first; --yes in scripts)
```

`manufact --help` and `manufact <command> --help` list every option.

## Running it

```sh
pnpm install                        # from libraries/typescript
cd packages/manufact
bun src/bin.ts --help               # or: pnpm start --help
bun run bundle                      # dist/manufact.js, about 380 KB minified
bun run compile                     # dist/manufact, a standalone binary
```

## Behavior scripts and agents can rely on

The CLI follows the [Vercel CLI design guidelines](https://vercel.com/design/cli).

- **Streams.** stdout carries only the result: a table, a detail view, a
  mutation's bare identifier (when piped or non-interactive), or one JSON
  document. Context, receipts, prompts, warnings, and errors go to stderr.
- **`--json`.** One document on stdout on success. On failure, nothing on
  stdout and one single-line error on stderr:
  `{ "status", "reason", "message", "next"?, "data", "userActionRequired"?, "retryable"?, "retryAfter"?, "requestId"? }`.
  `reason` is a stable code from `src/domain/Failure.ts`.
- **Exit codes.** `0` success, `1` failure, `2` usage error or missing input,
  `130` canceled.
- **Non-interactive mode.** With `--non-interactive`, `--json`, `CI`, a
  coding agent's environment, or no terminal, the CLI never prompts. Missing
  input fails with `action_required` and the exact command to run next. A
  detected agent never uses the stored current organization: it passes `--org`.
- **Pipes.** Tables are tab-separated with a header and ISO 8601 times.
- **Color.** `--no-color`, then `NO_COLOR`, then `FORCE_COLOR`, then whether
  each stream is a terminal.

## Configuration

| Variable          | Meaning                                                   |
| ----------------- | --------------------------------------------------------- |
| `MANUFACT_TOKEN`  | API key to use instead of the stored login (CI, agents)   |
| `MANUFACT_ORG`    | Organization slug or ID, like `--org`                     |
| `MANUFACT_API_URL`| Cloud origin (default `https://cloud.manufact.com`)       |

The login is stored in `~/.manufact/auth.json` (owner-only), in the same
format `mcp-use login` writes, so either CLI's login works for both.
`--global-config <DIR>` moves the directory.

## How it's built

```text
src/
  bin.ts                 Entry point: platform, presentation, and help layers
  Cli.ts                 Command tree and the top-level error boundary
  GlobalOptions.ts       Options every command accepts
  api/
    ManufactApi.gen.ts   Generated Cloud client (don't edit)
    CloudApi.ts          Base URL, auth header, GET-only retries, HTTP → Failure
  commands/              One module per noun; handlers only orchestrate
  domain/Failure.ts      The reason registry, exit codes, and JSON status
  services/              Mode, Output, CredentialStore, Session, Prompts
  ui/                    Rendering: gutter rows, receipts, tables, help, text
```

- Commands are `effect/cli` commands. Each handler reads `Output`, `Session`,
  and friends, and fails only with `Failure`, which carries a stable reason.
  `Cli.ts` renders every failure once and turns its reason into the exit code.
- `Mode` resolves interactivity, JSON, color, and terminal width once, so no
  command checks a TTY or an environment variable itself.
- `Session` resolves credentials (`--token`, `MANUFACT_TOKEN`, stored login)
  and the organization (`--org`, `MANUFACT_ORG`, current, only, or a prompt).

### Keeping the client in sync with Cloud

`src/api/ManufactApi.gen.ts` is generated from Cloud's OpenAPI document with
`@effect/openapi-generator`. `scripts/generate-api.ts` scopes the spec to the
operations and fields the CLI uses, so the generated client stays small and
`api:check` fails only when Cloud changes something the CLI depends on.

```sh
pnpm api:generate                   # regenerate from https://cloud.manufact.com/openapi.json
pnpm api:generate --spec spec.json  # or from a local file
pnpm api:check                      # fail if the generated file is stale
```

To use a new endpoint or field, add it to the operation list in
`scripts/generate-api.ts` and regenerate.

## Tests

```sh
bun test                            # black-box tests: the real CLI against a fake Cloud
pnpm typecheck
pnpm lint:effect                    # Effect language service diagnostics
```

Tests spawn `src/bin.ts` with an empty home directory and a clean environment,
point it at a fake Cloud (`test/helpers/cloud.ts`), and assert on exit codes,
stdout, stderr, stored files, and the requests Cloud received.
