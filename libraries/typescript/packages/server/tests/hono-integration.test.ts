import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { MCPServer } from "../src/index.js";

type AppEnv = {
  Variables: {
    tenantId: string;
  };
};

describe("Hono HTTP integration", () => {
  let server: MCPServer<never, AppEnv> | undefined;

  afterEach(async () => {
    await server?.close();
  });

  it("keeps the v1 getHandler alias without another serving path", () => {
    server = new MCPServer<never, AppEnv>({
      name: "hono-handler-alias",
      version: "1.0.0",
    });

    expect(server.getHandler()).toBe(server.fetch);
  });

  it("shares HTTP middleware state with custom routes and MCP callbacks", async () => {
    server = new MCPServer<never, AppEnv>({
      name: "hono-integration",
      version: "1.0.0",
    });

    server.use("*", async (context, next) => {
      context.set("tenantId", "acme");
      await next();
      context.header("x-http-middleware", "ran");
    });

    server.get("/health", (context) =>
      context.json({ ok: true, tenantId: context.get("tenantId") })
    );

    server.tool(
      {
        name: "request-context",
        inputSchema: z.object({}),
      },
      async (_input, context) => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              tenantId: context.get("tenantId"),
              aliasMatches: context.request === context.req,
              method: context.request?.method,
              pathname: context.request
                ? new URL(context.request.raw.url).pathname
                : undefined,
            }),
          },
        ],
      })
    );

    const listener = await server.listen(0);
    const health = await fetch(new URL("/health", listener.url));
    expect(await health.json()).toEqual({ ok: true, tenantId: "acme" });
    expect(health.headers.get("x-http-middleware")).toBe("ran");

    const transport = new StreamableHTTPClientTransport(new URL(listener.url));
    const client = new Client({ name: "hono-test", version: "1.0.0" });
    await client.connect(transport);
    try {
      const result = await client.callTool({
        name: "request-context",
        arguments: {},
      });
      const text = result.content.find((block) => block.type === "text");
      expect(text?.type === "text" ? JSON.parse(text.text) : undefined).toEqual(
        {
          tenantId: "acme",
          aliasMatches: true,
          method: "POST",
          pathname: "/mcp",
        }
      );
    } finally {
      await client.close();
    }
  });

  it("passes other JSON-like media types to custom routes and rejects malformed JSON with a JSON-RPC 400", async () => {
    server = new MCPServer<never, AppEnv>({
      name: "hono-json-body",
      version: "1.0.0",
    });
    server.post("/ingest", async (context) =>
      context.json({ lines: (await context.req.text()).trim().split("\n") })
    );
    // No try/catch: bad input must stay a 400, never a 500.
    server.post("/echo", async (context) =>
      context.json({ got: await context.req.json() })
    );

    const listener = await server.listen(0);
    const post = (path: string, contentType: string, body?: string) =>
      fetch(new URL(path, listener.url), {
        method: "POST",
        headers: { "content-type": contentType },
        ...(body !== undefined && { body }),
      });

    // JSON Lines contains "application/json" but is not one JSON document.
    const ingest = await post(
      "/ingest",
      "application/jsonl",
      '{"a":1}\n{"a":2}\n'
    );
    expect(ingest.status).toBe(200);
    expect(await ingest.json()).toEqual({ lines: ['{"a":1}', '{"a":2}'] });

    for (const body of ["not json", undefined]) {
      const bad = await post("/echo", "application/json", body);
      expect(bad.status).toBe(400);
      expect(await bad.json()).toMatchObject({
        jsonrpc: "2.0",
        error: { code: -32700 },
        id: null,
      });
    }

    const good = await post(
      "/echo",
      "application/json; charset=utf-8",
      '{"a":1}'
    );
    expect(await good.json()).toEqual({ got: { a: 1 } });

    const patch = await post("/echo", "application/json-patch+json", "[{bad");
    expect(patch.status).toBe(400);
  });

  it("answers malformed JSON on the MCP endpoint with a JSON-RPC parse error", async () => {
    server = new MCPServer<never, AppEnv>({
      name: "hono-json-parse-error",
      version: "1.0.0",
    });
    const listener = await server.listen(0);
    const response = await fetch(new URL("/mcp", listener.url), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: "{bad",
    });
    expect(response.status).toBe(400);
    const body = (await response.json()) as {
      jsonrpc: string;
      error: { code: number };
    };
    expect(body.jsonrpc).toBe("2.0");
    expect(body.error.code).toBe(-32700);
  });
});
