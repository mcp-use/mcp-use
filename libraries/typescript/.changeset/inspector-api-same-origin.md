---
"@mcp-use/inspector": minor
"@mcp-use/cli": patch
---

The standalone inspector now listens on `127.0.0.1` by default. Under `NODE_ENV=production` it still listens on every interface (`::`, IPv4 and IPv6). Set a different address with `--host` or `INSPECTOR_HOST`; the Docker image sets `INSPECTOR_HOST=::`. When choosing a port it now skips one that another local server already holds on any loopback or wildcard address. On a loopback address it accepts only `localhost`, `127.0.0.1` and `[::1]` as the request host.

The inspector API (`/inspector/api/*`: MCP proxy, OAuth proxy, events inbox) now accepts browser requests only from the inspector's own origin. It no longer sends `Access-Control-Allow-Origin: *`. To allow another origin, pass it in `allowedOrigins` to `mountInspector` (the existing `oauthProxyAllowedOrigins` option still works), or set `INSPECTOR_ALLOWED_ORIGINS` for the standalone CLI. Webhook deliveries continue to use signature verification. A host name that only looks like a loopback address, such as `127.example.com`, no longer counts as loopback: only `localhost`, `*.localhost`, `::1` and literal `127.x.x.x` addresses do.

`mcp-use dev` applies the same origin rule to inspector API routes, including tunnel controls, whichever inspector version the project has installed.
