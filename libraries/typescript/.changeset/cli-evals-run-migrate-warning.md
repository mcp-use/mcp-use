---
"@mcp-use/cli": patch
---

`evals run` still runs a suite in the old multi-turn format, but prints a `!` line telling you to run `mcp-use evals migrate <suite-id> --server <server>` (and `mcp-use evals migrate --server <server>` when several suites are old) with a link to the migration docs, and lists those suites under `needsMigration` in `--json` and `--json-file`, each with its `command` and dashboard `editUrl`.
