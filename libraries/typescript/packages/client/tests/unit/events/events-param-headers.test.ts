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
      {
        name: "root-annotation",
        delivery: ["poll"],
        inputSchema: { type: "object", "x-mcp-header": "Root" },
      },
      {
        name: "items-annotation",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          properties: {
            list: {
              type: "array",
              items: { type: "string", "x-mcp-header": "Item" },
            },
          },
        },
      },
      {
        name: "empty-name",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          properties: { r: { type: "string", "x-mcp-header": "" } },
        },
      },
      {
        name: "dependencies-annotation",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          dependencies: {
            a: {
              properties: { r: { type: "string", "x-mcp-header": "Dep" } },
            },
          },
        },
      },
      {
        name: "content-schema-annotation",
        delivery: ["poll"],
        inputSchema: {
          type: "object",
          properties: {
            blob: {
              type: "string",
              contentSchema: {
                properties: { r: { type: "string", "x-mcp-header": "C" } },
              },
            },
          },
        },
      },
    ];
    const session = { request: async () => ({ events }) };
    const catalog = await getEventsCatalog(session);
    expect(catalog.events.map((e) => e.name)).toEqual(["ok", "plain"]);
    const warned = warn.mock.calls.map((c) => c.join(" "));
    for (const name of [
      "bad-name",
      "non-primitive",
      "duplicate",
      "root-annotation",
      "items-annotation",
      "empty-name",
      "dependencies-annotation",
      "content-schema-annotation",
    ]) {
      expect(
        warned.some(
          (line) =>
            line.includes(`leaving event type '${name}'`) &&
            line.includes("invalid x-mcp-header")
        )
      ).toBe(true);
    }
    expect(
      warned.filter((line) => line.includes("leaving event type")).length
    ).toBe(8);
    warn.mockRestore();
  });
});

describe("withEventsHeaders catalog refresh and batches", () => {
  function listResponse(names: string[]) {
    return Response.json({
      jsonrpc: "2.0",
      id: 1,
      result: {
        events: names.map((name) => ({
          name,
          delivery: ["poll"],
          inputSchema: regionSchema,
        })),
      },
    });
  }

  it("forgets an event type that a later events/list no longer returns", async () => {
    const seen: Headers[] = [];
    let lists = 0;
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      if (String(init?.body ?? "").includes('"events/list"')) {
        lists += 1;
        return listResponse(
          lists === 1
            ? ["incident.created", "incident.closed"]
            : ["incident.closed"]
        );
      }
      return Response.json({ jsonrpc: "2.0", id: 2, result: {} });
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    const list = () =>
      f("https://example.test/mcp", {
        method: "POST",
        body: rpc("events/list", {}),
      });
    const poll = (name: string) =>
      f("https://example.test/mcp", {
        method: "POST",
        body: rpc("events/poll", { name, arguments: { region: "eu" } }),
      });

    await list();
    await poll("incident.created");
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("eu");

    await list();
    await poll("incident.created");
    expect(seen.at(-1)!.get("mcp-name")).toBe("incident.created");
    expect(seen.at(-1)!.get("mcp-param-region")).toBeNull();
    await poll("incident.closed");
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("eu");
  });

  it("keeps the catalog when an events/list response carries no event list", async () => {
    const seen: Headers[] = [];
    let lists = 0;
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      if (String(init?.body ?? "").includes('"events/list"')) {
        lists += 1;
        return lists === 1
          ? listResponse(["incident.created"])
          : Response.json({
              jsonrpc: "2.0",
              id: 1,
              error: { code: -32603, message: "boom" },
            });
      }
      return Response.json({ jsonrpc: "2.0", id: 2, result: {} });
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/poll", {
        name: "incident.created",
        arguments: { region: "eu" },
      }),
    });
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("eu");
  });

  it("does not mirror headers for a batch whose events requests disagree", async () => {
    const seen: Headers[] = [];
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      if (String(init?.body ?? "").includes('"events/list"')) {
        return listResponse(["incident.created"]);
      }
      return Response.json([]);
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    const msg = (id: number, region: string) => ({
      jsonrpc: "2.0",
      id,
      method: "events/poll",
      params: { name: "incident.created", arguments: { region } },
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: JSON.stringify([msg(2, "us"), msg(3, "eu")]),
    });
    expect(seen.at(-1)!.get("mcp-name")).toBeNull();
    expect(seen.at(-1)!.get("mcp-param-region")).toBeNull();

    // A batch whose events requests agree still gets the shared headers.
    await f("https://example.test/mcp", {
      method: "POST",
      body: JSON.stringify([msg(4, "us"), msg(5, "us")]),
    });
    expect(seen.at(-1)!.get("mcp-name")).toBe("incident.created");
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("us");
  });
});

describe("withEventsHeaders invalid annotations and concurrent lists", () => {
  it("does not learn schemas of event types with invalid annotations", async () => {
    const seen: Headers[] = [];
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      if (String(init?.body ?? "").includes('"events/list"')) {
        return Response.json({
          jsonrpc: "2.0",
          id: 1,
          result: {
            events: [
              {
                name: "incident.created",
                delivery: ["poll"],
                inputSchema: regionSchema,
              },
              {
                name: "bad.event",
                delivery: ["poll"],
                inputSchema: {
                  type: "object",
                  properties: {
                    region: { type: "string", "x-mcp-header": "Bad Name" },
                  },
                },
              },
            ],
          },
        });
      }
      return Response.json({ jsonrpc: "2.0", id: 2, result: {} });
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/poll", {
        name: "bad.event",
        arguments: { region: "eu" },
      }),
    });
    expect(seen.at(-1)!.get("mcp-name")).toBe("bad.event");
    expect(
      [...seen.at(-1)!.keys()].some((k) => k.startsWith("mcp-param-"))
    ).toBe(false);
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/poll", {
        name: "incident.created",
        arguments: { region: "eu" },
      }),
    });
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("eu");
  });

  it("does not let an older events/list that answers late overwrite a newer one", async () => {
    const seen: Headers[] = [];
    let releaseFirst: (() => void) | undefined;
    let lists = 0;
    const listOf = (names: string[]) =>
      Response.json({
        jsonrpc: "2.0",
        id: 1,
        result: {
          events: names.map((name) => ({
            name,
            delivery: ["poll"],
            inputSchema: regionSchema,
          })),
        },
      });
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      if (String(init?.body ?? "").includes('"events/list"')) {
        lists += 1;
        if (lists === 1) {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
          return listOf(["incident.created"]);
        }
        return listOf(["incident.closed"]);
      }
      return Response.json({ jsonrpc: "2.0", id: 2, result: {} });
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    const first = f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    releaseFirst!();
    await first;

    const poll = (name: string) =>
      f("https://example.test/mcp", {
        method: "POST",
        body: rpc("events/poll", { name, arguments: { region: "eu" } }),
      });
    await poll("incident.closed");
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("eu");
    await poll("incident.created");
    expect(seen.at(-1)!.get("mcp-param-region")).toBeNull();
  });
});

describe("withEventsHeaders failed HTTP list responses", () => {
  it("keeps the learned schemas when events/list fails with a non-2xx status", async () => {
    const seen: Headers[] = [];
    let lists = 0;
    const base = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      if (String(init?.body ?? "").includes('"events/list"')) {
        lists += 1;
        const body = {
          jsonrpc: "2.0",
          id: 1,
          result: {
            events:
              lists === 1
                ? [
                    {
                      name: "incident.created",
                      delivery: ["poll"],
                      inputSchema: regionSchema,
                    },
                  ]
                : [],
          },
        };
        return Response.json(body, { status: lists === 1 ? 200 : 500 });
      }
      return Response.json({ jsonrpc: "2.0", id: 2, result: {} });
    });
    const f = withEventsHeaders(base as unknown as typeof fetch);
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/list", {}),
    });
    await f("https://example.test/mcp", {
      method: "POST",
      body: rpc("events/poll", {
        name: "incident.created",
        arguments: { region: "eu" },
      }),
    });
    expect(seen.at(-1)!.get("mcp-param-region")).toBe("eu");
  });
});
