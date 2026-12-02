---
"@mcp-use/cli": patch
---

Stop `mcp-use evals run --wait` from passing a run that finishes after `--timeout`. When the timeout was shorter than the poll interval, the CLI slept the full interval and then polled once more, so a run that finished after the deadline could pass instead of failing with `eval_wait_timeout`. The wait now ends at the deadline without another poll.
