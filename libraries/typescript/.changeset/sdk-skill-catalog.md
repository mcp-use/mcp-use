---
"mcp-use": minor
"@mcp-use/cli": minor
---

Skill manifests include byte sizes and SHA-256 digests so clients can verify files. On `2026-07-28`, catalog responses also include cache hints.

The CLI validates skills during development and builds. Quote numbers and booleans in `metadata` so all values are strings. Each skill defaults to a limit of 512 files and 16 MiB. Discovery skips hidden entries and symbolic links.
