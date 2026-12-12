---
"@mcp-use/cli": minor
---

Add `mcp-use profiles list`, `profiles create` and `profiles rm`. `profiles create --url <mcp-url>` (or `--server <id-or-slug>`) creates a profile and prints a Manufact link where you sign in to the MCP server with OAuth; in a terminal it opens the link and waits until the profile is connected, and with `--json` or without a terminal it prints the link and exits. `profiles create --bearer <token>` or `--header <name:value>` creates a profile with static credentials. Pass the profile to `evals run` or `checklist run` with `--profile <id>`.
