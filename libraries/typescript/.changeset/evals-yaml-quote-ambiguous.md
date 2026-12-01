---
"@mcp-use/cli": patch
---

Fix eval suite YAML export quoting so prompts ending in a colon or looking like hexadecimal or octal integers (for example `Summarize:` or `0x10`) round-trip through suite-file validation instead of failing it.
