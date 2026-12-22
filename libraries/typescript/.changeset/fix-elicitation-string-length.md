---
"@mcp-use/client": patch
---

Fix elicitation string validation for `minLength` and `maxLength`. Lengths are now counted in Unicode code points, as JSON Schema requires, so a single emoji passes `maxLength: 1` and fails `minLength: 2`. Previously, some Zod 4 releases (such as 4.4.3) counted UTF-16 code units, so the result depended on the installed Zod version.
