# Eval suites

An eval suite replays a conversation against a deployed server in one or more
clients, checks the expected tool calls, and has a judge score the result
against a rubric. Keep suites as YAML files in the repository and push them:

```bash
mcp-use evals push evals/ --json
mcp-use evals run --all --wait --json
mcp-use evals report RUN_ID --json
```

Every suite has a UUID and a slug (its ID within the server, such as
`rome-weather`). A suite ID is either one. Commands that select an existing
suite take a suite ID, never a name, because names aren't unique: `get`,
`export`, `update`, `rm`, `run` and `runs --suite` (`mcp-use evals list --json`
shows `id`, the UUID, and `slug`). For example
`mcp-use evals run rome-weather --wait` or `mcp-use evals get SUITE_ID`. A name
or a file path fails with `eval_suite_not_found`. `evals run --all` runs every
enabled suite.

The CLI owns the file format: `push` validates every file locally and checks
each `id` against the server's suites before writing any, then creates or
updates one suite per file through Cloud's JSON API. A file's `id` is a UUID
(that suite must exist) or a slug (it updates the suite with that slug or
creates one with it), and `push` prints `Created` or `Updated` per file.
Renaming a suite in its file keeps the same suite. If any file is invalid, or
two name the same suite, `push` lists every file's error, writes nothing and
exits 1. If Cloud rejects one suite, `push` reports it with its error `code`,
writes the others and exits 1. `push --dry-run` runs the checks and prints
what would change. A file is the suite's whole definition, so writing it
resets every omitted field to its default. `push` never deletes suites; use
`mcp-use evals rm SUITE_ID --yes` when a file is removed. To start from a
suite built in the dashboard, run `mcp-use evals export SUITE_ID --out evals/`,
which writes `evals/<slug>.yaml`.

## File format

```yaml
id: rome-weather
name: Rome weather
task: What's the weather in Rome right now?
judge: Gives the current temperature in Rome.
threshold: 0.7
required-tools:
  - name: get_weather
    args:
      city: { contains: rome }
      date: { any: true, require-present: true }
disallowed-tools: [delete_city]
clients:
  manufact-inspector: { models: [openai/gpt-6.2-sol] }
  claude-code: { model: anthropic/claude-sonnet-5.5, tool-search: true }
  claude-web: { model: default }
enabled: true
```

- `id`, `name`, `task` and `clients` are required. `id` is the suite's UUID or slug: a
  slug is lowercase letters and digits in groups joined by single hyphens, at
  most 64 characters, unique per server. It is never derived from `name`.
  `name` is only the display name.
- `task` is what the model is asked; `judge` is the passing criteria (default
  scoring when omitted); `threshold` is the passing score, 0 to 1.
- `required-tools`: each tool must be called at least once, anywhere in the
  run. Arguments match as follows: a string matches case-insensitively, and
  `any` accepts any value. `{ contains }`, `{ pattern }` (a case-insensitive
  regex) and `{ any: true, require-present: true }` are supported. Other
  values must match exactly.
- `disallowed-tools`: tool names hidden from the model, to test that it
  manages without them. Manufact Inspector and the agent harnesses hide them;
  the web and native apps can't, so on those clients the tools stay visible.
- `clients` is required, with at least one client; a file without it fails
  before anything is written. A suite that runs only on Cursor or the native
  apps exports without `clients` and needs one added before it can be pushed.
  Keys:
  `manufact-inspector` (OpenRouter IDs; `mcp-use evals models --json` lists
  them), `claude-code`, `codex`, `pi` (coding agents in a sandbox;
  `mcp-use evals options --harness <client> --json` lists their models),
  `chatgpt-web` and `claude-web` (`model: default` runs the app's default
  model and is accepted only for these two; `evals options` lists
  chosen-model IDs). Each takes `model` or `models`, and each model runs as
  its own execution. `tool-search` is for `claude-code` only, and is one
  setting for every model listed under it.
- A suite in the old multi-turn format (follow-up turns after the task) can't
  be exported or shown as a file: `export` and `get` fail with
  `eval_suite_needs_migration`. Run `mcp-use evals migrate <suite-id>` (or
  `mcp-use evals migrate` for every old-format suite on the server; add
  `--dry-run` to preview), then retry. Migrating folds the turns into the task
  and their checks into `required-tools`; see
  https://docs.manufact.com/dashboard/testing#migrate-multi-turn-suites.
  `evals run` still runs it, prints a `!` line with the `mcp-use evals migrate`
  command to run, and lists it under `needsMigration` in `--json` and
  `--json-file`.
- Every key the format defines is kebab-case; `args` keys are the tool's own
  parameter names.
- Unknown fields are rejected, so a typo fails instead of being ignored.
- Cursor, the native apps and plugin lifecycle can't be set in files yet; a
  push keeps what the suite has for them.

## Running

`run` starts runs on Cloud and returns their IDs. With `--wait`, it exits 1
unless every run passes. On timeout (`eval_wait_timeout`) the runs keep going;
read them later with `report`. Stopping `run --wait` with SIGINT or SIGTERM
(Ctrl+C, a cancelled CI job) cancels the unfinished runs it started. Starting a run is not idempotent. `run`
looks for a run a lost start created before retrying it, but only as best
effort (it retries when Cloud can't be read in time), so before starting a
suite again yourself, check `mcp-use evals runs --json`. `--branch NAME` targets a branch environment instead of production.
`--profile ID` signs in with that profile instead of the server's own (not for
native apps or plugin-lifecycle clients); a Cloud that ignores it gets the run
cancelled and the command fails.
A suite that can't start doesn't stop the others: `run` retries dropped
connections, timeouts, 5xx and 429 up to 3 attempts, skips a suite Cloud
rejects, and stops starting on 401/403 (signed out, no access, credits or plan).
Suites without a run are listed in `notStarted` in the JSON, `--json-file`
and the Markdown report (also when none started), and the command exits 1
after reporting the runs that did start.
In CI, `--json-file PATH` and `--markdown-file PATH` (with `--wait`) write the
results and a Markdown report to files; on timeout both get the runs as they
stand.
