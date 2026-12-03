---
"@mcp-use/cli": minor
---

Add `mcp-use profiles list`, `profiles create` and `profiles rm`. `profiles create --url <mcp-url>` (or `--server <id-or-slug>`) creates a sign-in profile and prints a Manufact link where you sign in to the MCP server with OAuth. In a terminal it opens the link and waits until the profile is connected; with `--json` or without a terminal it prints the link and exits unless you pass `--wait`. While waiting, a profile nobody signs in to before `--timeout` (default 900 seconds) is deleted. Pass the profile to `evals run` or `checklist run` with `--profile <id>`.
