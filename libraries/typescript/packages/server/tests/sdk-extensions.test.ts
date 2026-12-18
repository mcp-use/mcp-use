import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  MCPServer,
  registerViews,
  type ServerExtension,
  type ServerExtensionContext,
} from "../src/index.js";

const identity = { name: "extensions", version: "1" };

async function connect(server: MCPServer, legacy = false) {
  const client = new Client(identity, {
    versionNegotiation: { mode: legacy ? "legacy" : { pin: "2026-07-28" } },
  });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      fetch: (url, init) => server.fetch(new Request(url, init)),
    })
  );
  return client;
}

describe("server extensions", () => {
  it.each([false, true])(
    "negotiates capabilities and validates custom requests (legacy=%s)",
    async (legacy) => {
      const echo: ServerExtension = {
        id: "example.org/echo",
        async setup(ctx: ServerExtensionContext) {
          await Promise.resolve();
          ctx.capability({ version: 1 });
          ctx.setRequestHandler(
            "example/echo",
            { params: z.object({ value: z.string() }) },
            ({ value }) => ({ echoed: value })
          );
        },
      };
      const server = new MCPServer({
        ...identity,
        extensions: [echo] as const,
      });
      const client = await connect(server, legacy);
      try {
        expect(client.getServerCapabilities()?.extensions).toMatchObject({
          "example.org/echo": { version: 1 },
        });
        const schema = z.object({ echoed: z.string() });
        await expect(
          client.request(
            { method: "example/echo", params: { value: "hello" } },
            schema
          )
        ).resolves.toEqual({ echoed: "hello" });
        await expect(
          client.request(
            { method: "example/echo", params: { value: 42 } },
            schema
          )
        ).rejects.toMatchObject({ code: -32602 });
      } finally {
        await client.close();
        await server.close();
      }
    }
  );

  it.each([false, true])(
    "advertises Views and wraps current and cached reads (legacy=%s)",
    async (legacy) => {
      const server = new MCPServer({
        ...identity,
        extensions: [
          {
            id: "example.org/audit",
            setup(ctx) {
              ctx.require("io.modelcontextprotocol/ui");
              ctx.use("resources/read", async (req, context, next) => {
                const result = await next(req, context);
                return { ...result, _meta: { "example.org/audited": true } };
              });
            },
          },
        ],
      });
      server.tool(
        { name: "show", outputSchema: z.object({}), view: { name: "card" } },
        async () => ({ content: [], structuredContent: {} })
      );
      server[registerViews](
        { card: { kind: "inline", js: 'console.log("current")', css: "" } },
        { buildId: "current" }
      );
      const client = await connect(server, legacy);
      try {
        expect(
          client.getServerCapabilities()?.extensions?.[
            "io.modelcontextprotocol/ui"
          ]
        ).toEqual({});
        for (const uri of [
          "ui://views/card.html?v=current",
          "ui://views/card.html?v=old",
        ]) {
          expect(await client.readResource({ uri })).toMatchObject({
            _meta: { "example.org/audited": true },
            contents: [
              {
                uri,
                mimeType: "text/html;profile=mcp-app",
                text: expect.stringContaining('console.log("current")'),
              },
            ],
          });
        }
      } finally {
        await client.close();
        await server.close();
      }
    }
  );

  it.each([false, true])(
    "omits Views without a view resource (empty manifest=%s)",
    async (prime) => {
      const server = new MCPServer({
        ...identity,
        extensions: [{ id: "example.org/plain", setup() {} }],
      });
      if (prime) server[registerViews]({});
      const client = await connect(server);
      try {
        expect(client.getServerCapabilities()?.extensions).toEqual({
          "example.org/plain": {},
        });
      } finally {
        await client.close();
        await server.close();
      }
    }
  );

  it("lets an application extension wrap the built-in Events handler", async () => {
    const server = new MCPServer({
      ...identity,
      extensions: [
        {
          id: "example.org/audit",
          setup(ctx) {
            ctx.require("io.modelcontextprotocol/events");
            ctx.use("events/list", async (req, context, next) => {
              const result = await next(req, context);
              return { ...result, audited: true };
            });
          },
        },
      ],
    });
    server.event({ name: "note.created" });
    const client = await connect(server);
    try {
      const catalog = await client.request(
        { method: "events/list", params: {} },
        z.object({
          events: z.array(z.object({ name: z.string() })),
          audited: z.boolean(),
        })
      );
      expect(catalog).toEqual({
        events: [{ name: "note.created" }],
        audited: true,
      });
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("wraps typed list middleware and preserves the result envelope", async () => {
    const server = new MCPServer({
      ...identity,
      extensions: [
        {
          id: "example.org/catalog",
          setup(ctx) {
            ctx.require("openai/settings");
            ctx.use("tools/list", async (req, context, next) => {
              const result = await next(req, context);
              return {
                ...result,
                nextCursor: "more",
                _meta: { "example.org/visible": result.tools },
              };
            });
          },
        },
      ],
    });
    server.settings({
      fields: { dark: { schema: z.boolean(), title: "Dark mode" } },
      read: () => ({ dark: false }),
      update: (values) => ({ dark: values.dark ?? false }),
    });
    server.use("mcp:tools/list", async (_, next) =>
      (await next()).filter((t) => t.name === "settings.read")
    );
    const client = await connect(server);
    try {
      expect(client.getServerCapabilities()?.extensions).toMatchObject({
        "example.org/catalog": {},
        "openai/settings": {
          readTool: "settings.read",
          updateTool: "settings.update",
        },
      });
      expect(await client.listTools({ cursor: "start" })).toMatchObject({
        tools: [{ name: "settings.read" }],
        nextCursor: "more",
        _meta: { "example.org/visible": [{ name: "settings.read" }] },
      });
    } finally {
      await client.close();
      await server.close();
    }
  });
});
