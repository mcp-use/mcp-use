---
"@mcp-use/cli": minor
---

Add `mcp-use profiles list`, `profiles create` and `profiles rm`. `profiles create --url <mcp-url>` (or `--server <id-or-slug>`) creates a sign-in profile, prints a Manufact link where you sign in to the MCP server with OAuth, and waits until the profile is connected. Pass the profile to `evals run` or `checklist run` with `--profile <id>`.
