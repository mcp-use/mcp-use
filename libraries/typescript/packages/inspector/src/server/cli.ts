#!/usr/bin/env node

import { serve } from "@hono/node-server";
import open from "open";
import {
  createStandaloneInspectorApp,
  isLoopbackBindHost,
  isWildcardBindHost,
  parseAllowedOrigins,
  resolveStandaloneAllowLoopback,
  resolveStandaloneHost,
  stripBrackets,
} from "./standalone-app.js";
import {
  findAvailablePort,
  formatErrorDiagnostic,
  isValidUrl,
} from "./utils.js";
import { getInspectorVersion } from "./version.js";

const args = process.argv.slice(2);
let mcpUrl: string | undefined;
let startPort = 8080;
let hostFlag: string | undefined;
let noOpen = false;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--url") {
    if (i + 1 >= args.length || args[i + 1].startsWith("-")) {
      console.error("Error: --url requires a value");
      process.exit(1);
    }
    const url = args[i + 1];
    if (!isValidUrl(url)) {
      console.error("Error: Invalid URL format.");
      console.error("URL must start with http://, https://, ws://, or wss://");
      process.exit(1);
    }
    mcpUrl = url;
    i++;
  } else if (args[i] === "--port") {
    if (i + 1 >= args.length || args[i + 1].startsWith("-")) {
      console.error("Error: --port requires a value");
      process.exit(1);
    }
    const parsedPort = Number.parseInt(args[i + 1], 10);
    if (Number.isNaN(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      console.error("Error: Port must be a number between 1 and 65535.");
      process.exit(1);
    }
    startPort = parsedPort;
    i++;
  } else if (args[i] === "--host") {
    if (i + 1 >= args.length || args[i + 1].startsWith("-")) {
      console.error("Error: --host requires a value");
      process.exit(1);
    }
    hostFlag = args[i + 1];
    i++;
  } else if (args[i] === "--no-open") {
    noOpen = true;
  } else if (args[i] === "--version" || args[i] === "-v") {
    console.log(getInspectorVersion());
    process.exit(0);
  } else if (args[i] === "--help" || args[i] === "-h") {
    console.log(`
MCP Inspector - Inspect and debug MCP servers

Usage:
  npx @mcp-use/inspector [options]

Options:
  --url <url>    MCP server URL to auto-connect to (e.g., http://localhost:3000/mcp)
  --port <port>  Starting port to try (default: 8080, will find next available)
  --host <host>  Address to listen on (default: 127.0.0.1; every interface
                 when NODE_ENV=production). Also read from INSPECTOR_HOST.
  --no-open      Do not auto-open inspector in browser
  --version, -v  Show the inspector version
  --help, -h     Show this help message

Examples:
  npx @mcp-use/inspector --url http://localhost:3000/mcp
  npx @mcp-use/inspector --url http://localhost:3000/mcp --port 9000
  npx @mcp-use/inspector
`);
    process.exit(0);
  } else {
    console.error("Error: Unknown option.");
    console.error("Run with --help to see available options.");
    process.exit(1);
  }
}

const host = stripBrackets(resolveStandaloneHost(hostFlag, process.env));

// The browser URL for the listener: the default loopback and wildcard binds
// are reachable as localhost; any other address only by itself.
const displayHost =
  ["localhost", "127.0.0.1", "::1"].includes(host) || isWildcardBindHost(host)
    ? "localhost"
    : host.includes(":")
      ? `[${host}]`
      : host;

// `::` is Node's own default listen address. Passing no hostname for it keeps
// Node's fallback to `0.0.0.0` on machines without IPv6.
const listenHost = host === "::" ? undefined : host;

async function startServer() {
  try {
    const app = createStandaloneInspectorApp({
      host,
      autoConnectUrl: mcpUrl,
      allowLoopback: resolveStandaloneAllowLoopback(host, process.env),
      allowedOrigins: parseAllowedOrigins(
        process.env.INSPECTOR_ALLOWED_ORIGINS
      ),
      manufactChatUrl: process.env.MANUFACT_CHAT_URL,
    });
    const port = await findAvailablePort(startPort, listenHost);
    serve({
      fetch: app.fetch,
      port,
      hostname: listenHost,
    });
    console.log(
      `MCP Inspector started at http://${displayHost}:${port}/inspector`
    );
    if (!isLoopbackBindHost(host)) {
      console.warn(
        `The Inspector proxy is reachable from the network (listening on ${host}).`
      );
    }
    if (mcpUrl) {
      console.log("Auto-connect configured.");
    }
    if (!noOpen) {
      const openUrl = new URL(`http://${displayHost}:${port}/inspector`);
      if (mcpUrl) {
        openUrl.searchParams.set("autoConnect", mcpUrl);
      }
      try {
        await open(openUrl.toString());
        console.log("Browser opened.");
      } catch (error) {
        console.log(
          `Browser could not be opened automatically. Open ${openUrl.toString()} manually.`
        );
        console.error(`Browser open error: ${formatErrorDiagnostic(error)}`);
      }
    }
    return { port, fetch: app.fetch };
  } catch (error) {
    console.error(
      `Failed to start server (StartupError): ${formatErrorDiagnostic(error)}`
    );
    process.exit(1);
  }
}

startServer();
