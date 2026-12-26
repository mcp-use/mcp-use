---
"@mcp-use/cli": patch
---

Fixed the generated `mcp-env.d.ts` emitting a bare module specifier when the server entry is a dot-prefixed file or lives in a dot-prefixed directory (for example `.mcp/index.ts`). Such paths are now written as relative imports (`./.mcp/index.js`).
