import { describe, expect, it, vi } from "vitest";
import { getEventsCatalog, withEventsHeaders } from "../../../src/events.js";

const regionSchema = {
  type: "object",
  properties: { region: { type: "string", "x-mcp-header": "Region" } },
};

const listResult = {
  jsonrpc: "2.0",
  id: 1,
  result: {
    events: [
      {
        name: "incident.created",
        delivery: ["poll"],
        inputSchema: regionSchema,
      },
    ],
  },
};

function rpc(method: string, params: Record<string, unknown>) {
  return JSON.stringify({ jsonrpc: "2.0", id: 2, method, params });
}

describe("events Mcp-Param headers", () => {
  for (const sse of [false, true]) {
    it(`mirrors annotated arguments after a ${sse ? "SSE" : "JSON"} events/list`, async () => {
      const seen: Headers[] = [];
      const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
        seen.push(new Headers(init?.headers));
        const body = String(init?.body ?? "");
        if (body.includes('"events/list"')) {
          return sse
            ? new Response(
                `event: message\ndata: ${JSON.stringify(listResult)}\n\n`,
                {
                  headers: { "content-type": "text/event-stream" },
                }
              )
            : Response.json(listResult);
        }
        return Response.json({ jsonrpc: "2.0", id: 2, result: {} });
      });
      const f = withEventsHeaders(base as unknown as typeof fetch);
      const listed = await f("https://example.test/mcp", {
        method: "POST",
        body: rpc("events/list", {}),
      });
      // The caller can still read the body.
      expect(await listed.text()).toContain("incident.created");

      for (const method of [
        "events/poll",
        "events/stream",
        "events/subscribe",
        "events/unsubscribe",
      ]) {
        await f("https://example.test/mcp", {
          method: "POST",
          body: rpc(method, {
            name: "incident.created",
            arguments: { region: "us-west1" },
          }),
        });
        const h = seen.at(-1)!;
        expect(h.get("mcp-name")).toBe("incident.created");
        expect(h.get("mcp-param-region")).toBe("us-west1");
      }
    });
  }

  it("sends no Mcp-Param header for an event type that was never listed", async () => {
    const seen: Headers[] = [];
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      return Response.json({});
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/poll", { name: "unknown", arguments: { region: "x" } }),
    });
    expect(seen[0]!.get("mcp-name")).toBe("unknown");
    expect(seen[0]!.get("mcp-param-region")).toBeNull();
  });
});

describe("getEventsCatalog invalid x-mcp-header annotations", () => {
  it("leaves out event types with invalid annotations and keeps valid ones", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const events = [
      { name: "ok", delivery: ["poll"], inputSchema: regionSchema },
      {
        name: "bad-name",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          properties: { r: { type: "string", "x-mcp-header": "Bad Name" } },
        },
      },
      {
        name: "non-primitive",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          properties: { r: { type: "object", "x-mcp-header": "R" } },
        },
      },
      {
        name: "duplicate",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          properties: {
            a: { type: "string", "x-mcp-header": "Same" },
            b: { type: "integer", "x-mcp-header": "same" },
          },
        },
      },
      { name: "plain", delivery: ["poll"], inputSchema: { type: "object" } },
    ];
    const session = { request: async () => ({ events }) };
    const catalog = await getEventsCatalog(session);
    expect(catalog.events.map((e) => e.name)).toEqual(["ok", "plain"]);
    warn.mockRestore();
  });
});
