# Working on the manufact CLI

Read `README.md` first for the layout and the output contract.

## Effect

This package is written with Effect 4 (`effect`, `effect/cli`,
`effect/http`) on Bun. Before changing Effect code, read
`node_modules/effect/AGENTS.md` in full, and search `node_modules/effect/src`
for the real APIs rather than relying on memory of Effect 3.

- `Effect.gen` inline, `Effect.fn("name")` for traced functions, and
  `Effect.fnUntraced` for helpers. Don't `.pipe` an `Effect.fn`; pass the
  combinators as extra arguments.
- Services are `Context.Service` classes with a `static layer`.
- Parse untrusted data with `Schema`; use `Predicate`, `DateTime`, `Duration`,
  and `Schedule` instead of hand-written guards, `Date`, and sleep loops.
- `pnpm lint:effect` runs the Effect language service and must stay clean.

## Command rules

- Handlers fail only with `Failure` (`src/domain/Failure.ts`). Pick a reason
  from the registry; the reason decides the exit code and JSON status. Adding
  a reason is fine; renaming one breaks scripts.
- Write through `Output`: results to stdout, everything else to stderr, and
  nothing human-readable with `--json` (use `writeResult`, `output.info`, and
  `output.warn`). A mutation prints its bare identifier with
  `output.identifier`.
- Never check TTYs, `CI`, or agent variables in a command: read `Output.mode`.
- Map HTTP failures with `client.attempt({ action, notFound, outcome })`. Set
  `outcome` on every mutation that isn't idempotent, so a lost response reads
  as an unknown outcome instead of a failure. Only GET requests retry.
- Destructive commands confirm interactively and need `--yes` otherwise.
- Sanitize text from Cloud with `sanitize` before printing it.

## Cloud API

Don't edit `src/api/ManufactApi.gen.ts`. Add the operation or field to
`scripts/generate-api.ts` and run `pnpm api:generate`.

## Tests

Follow the repository's `writing-tests` skill. Tests run the real CLI against
the fake Cloud in `test/helpers/` and assert on exit codes, streams, files,
and requests, with literal expected values. Run `bun test` and
`pnpm typecheck` before committing; from `libraries/typescript`, also run
`pnpm lint`, `pnpm format:check`, and `pnpm knip`.
