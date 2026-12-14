import { describe, expect, it } from "vitest";
import { z } from "zod";

import { EventsError, MCPServer } from "../src/index.js";

const info = { name: "notes", version: "1.0.0" };
const event = "note.created";

function post(
  method: string,
  params: Record<string, unknown> = {},
  {
    client = "test",
    headers = {},
    legacy = false,
  }: {
    client?: string;
    headers?: Record<string, string>;
    legacy?: boolean;
  } = {}
) {
  return new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(!legacy && {
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": method,
        ...(typeof params.name === "string" && { "mcp-name": params.name }),
      }),
      ...headers,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 7,
      method,
      params: {
        ...params,
        ...(!legacy && {
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientInfo": {
              name: client,
              version: "1",
            },
            "io.modelcontextprotocol/clientCapabilities": {
              extensions: { "io.modelcontextprotocol/events": {} },
            },
          },
        }),
      },
    }),
  });
}

describe("MCP Events extension over HTTP", () => {
  it("advertises both dialects and selects the catalog from the request envelope", async () => {
    const server = new MCPServer({
      ...info,
      events: { allowInsecureCallbacks: true },
    });
    server.event({ name: event });
    const discovery = await server.fetch(post("server/discover"));
    expect(await discovery.json()).toMatchObject({
      result: {
        capabilities: {
          events: {},
          extensions: {
            "io.modelcontextprotocol/events": { listChanged: true },
          },
        },
      },
    });

    const standard = await server.fetch(post("events/list"));
    expect(await standard.json()).toMatchObject({
      id: 7,
      result: {
        resultType: "complete",
        events: [{ name: event, delivery: ["webhook", "poll"] }],
        _meta: {
          "io.modelcontextprotocol/serverInfo": info,
          "com.mcp-use/events": { insecure: true },
        },
      },
    });
    const openai = await server.fetch(
      post("events/list", {}, { client: "openai-mcp (Codex)" })
    );
    expect(await openai.json()).toMatchObject({
      result: { events: [{ name: event, delivery: ["webhook"] }] },
    });
    await server.close();
  });

  it("keeps the poll log across HTTP requests and preserves refusal details", async () => {
    const server = new MCPServer(info);
    const handle = server.event({
      name: event,
      onSubscribe(_ctx, args) {
        if (args.private)
          throw new EventsError("forbidden", "Denied", { reason: "private" });
      },
    });
    const first = await server.fetch(post("events/poll", { name: event }));
    const {
      result: { cursor },
    } = (await first.json()) as { result: { cursor: string } };
    await handle.emit({ text: "hello" }, { eventId: "evt_1" });
    const next = await server.fetch(
      post("events/poll", { name: event, cursor })
    );
    expect(await next.json()).toMatchObject({
      result: { events: [{ eventId: "evt_1", data: { text: "hello" } }] },
    });

    const refused = await server.fetch(
      post("events/poll", { name: event, arguments: { private: true } })
    );
    expect(await refused.json()).toMatchObject({
      id: 7,
      error: { code: -32024, data: { reason: "private" } },
    });
    await server.close();
  });

  it("verifies webhook subscriptions and removes them through separate requests", async () => {
    const challenges: string[] = [];
    const server = new MCPServer({
      ...info,
      events: {
        allowInsecureCallbacks: true,
        fetch: async (_url, init) => {
          const { challenge } = JSON.parse(String(init?.body)) as {
            challenge: string;
          };
          challenges.push(challenge);
          return Response.json({ challenge });
        },
      },
    });
    server.event({ name: event });
    const params = {
      name: event,
      delivery: {
        mode: "webhook",
        url: "https://hooks.example.test/notes",
        secret: `whsec_${Buffer.alloc(32, 1).toString("base64")}`,
      },
    };
    const subscribed = await server.fetch(post("events/subscribe", params));
    expect(challenges).toEqual([expect.stringMatching(/.+/)]);
    expect(await subscribed.json()).toMatchObject({
      result: { id: expect.any(String) },
    });
    const removed = await server.fetch(post("events/unsubscribe", params));
    expect(await removed.json()).toMatchObject({
      result: { resultType: "complete" },
    });
    const missing = await server.fetch(post("events/unsubscribe", params));
    expect(await missing.json()).toMatchObject({
      error: { code: -32023, data: { kind: "subscription" } },
    });
    await server.close();
  });

  it("rejects mismatched routing and argument headers before calling onSubscribe", async () => {
    const server = new MCPServer(info);
    let checks = 0;
    server.event({
      name: event,
      inputSchema: z.object({
        channel: z.string().meta({ "x-mcp-header": "Channel" }),
      }),
      onSubscribe() {
        checks++;
      },
    });
    const params = { name: event, arguments: { channel: "notes" } };
    for (const headers of [
      { "mcp-method": "events/subscribe" },
      { "mcp-name": "note.changed" },
      { "mcp-param-channel": "other" },
    ]) {
      const rejected = await server.fetch(
        post("events/poll", params, { headers })
      );
      expect(rejected.status).toBe(400);
      expect(await rejected.json()).toMatchObject({ error: { code: -32020 } });
    }
    expect(checks).toBe(0);
    const accepted = await server.fetch(
      post("events/poll", params, { headers: { "mcp-param-channel": "notes" } })
    );
    expect(accepted.status).toBe(200);
    expect(checks).toBe(1);
    await server.close();
  });

  it("preserves legacy JSON and honors strict version rejection", async () => {
    const server = new MCPServer(info);
    server.event({ name: event });
    const hello = await server.fetch(
      post(
        "initialize",
        {
          protocolVersion: "2025-11-25",
          clientInfo: { name: "openai-mcp", version: "1" },
          capabilities: {},
        },
        { legacy: true }
      )
    );
    const data = (await hello.text())
      .split("\n")
      .find((line) => line.startsWith("data:"))!;
    expect(JSON.parse(data.slice(5))).toMatchObject({
      result: { capabilities: { events: {} } },
    });
    const legacy = await server.fetch(
      post("events/list", {}, { legacy: true })
    );
    expect(legacy.headers.get("content-type")).toContain("application/json");
    expect(await legacy.json()).toEqual({
      jsonrpc: "2.0",
      id: 7,
      result: {
        events: [
          expect.objectContaining({ name: event, delivery: ["webhook"] }),
        ],
      },
    });
    await server.close();

    const strict = new MCPServer({ ...info, legacy: "reject" });
    strict.event({ name: event });
    const rejected = await strict.fetch(
      post("events/list", {}, { legacy: true })
    );
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toMatchObject({ error: { code: -32022 } });
    await strict.close();
  });

  it("acknowledges the Events filter alongside core subscriptions", async () => {
    const server = new MCPServer(info);
    server.event({ name: event });
    const response = await server.fetch(
      post("subscriptions/listen", {
        notifications: { eventsListChanged: true, toolsListChanged: true },
      })
    );
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body!.getReader();
    const frame = new TextDecoder().decode((await reader.read()).value);
    await reader.cancel();
    const data = frame.split("\n").find((line) => line.startsWith("data:"))!;
    expect(JSON.parse(data.slice(5))).toMatchObject({
      method: "notifications/subscriptions/acknowledged",
      params: {
        notifications: { eventsListChanged: true, toolsListChanged: true },
      },
    });
    await server.close();
  });
});
