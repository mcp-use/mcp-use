---
"mcp-use": patch
---

Serve `.mjs` files from `public/` and built view and landing assets as `application/javascript`, and `.wasm` files as `application/wasm`. They were served as `application/octet-stream`, so browsers refused to load them as module scripts or module workers (for example pdf.js's `pdf.worker.min.mjs`), and `WebAssembly.instantiateStreaming` rejected them.
