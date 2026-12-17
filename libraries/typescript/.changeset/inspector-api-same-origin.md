---
"@mcp-use/inspector": minor
"@mcp-use/cli": patch
---

The standalone inspector now listens on `127.0.0.1` by default, or `0.0.0.0` under `NODE_ENV=production`. Set a different address with `--host` or `INSPECTOR_HOST`; the Docker image sets `INSPECTOR_HOST=0.0.0.0`. On a loopback address it accepts only `localhost`, `127.0.0.1` and `[::1]` as the request host.

The inspector API (`/inspector/api/*`: MCP proxy, OAuth proxy, events inbox) now accepts browser requests only from the inspector's own origin. It no longer sends `Access-Control-Allow-Origin: *`. To allow another origin, pass it in `oauthProxyAllowedOrigins` to `mountInspector`, or set `INSPECTOR_ALLOWED_ORIGINS` for the standalone CLI. `*` accepts every origin, for public deployments. `mountMcpProxy` accepts a matching `allowedOrigins` option. The proxies treat only literal `127.x.x.x` addresses as loopback.

`mcp-use dev` applies the same origin rule to inspector API routes, including tunnel controls, whichever inspector version the project has installed.
