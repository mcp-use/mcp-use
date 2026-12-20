import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { Client, type ClientOptions } from "@modelcontextprotocol/client";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createConnectorFromConfig } from "../../../src/core/config.js";
import { HttpConnector } from "../../../src/transport/http.js";

const meta = {
  "io.modelcontextprotocol/serverInfo": { name: "relisten", version: "1.0.0" },
};

interface FixtureOptions {
  /** `ttlMs` on tools/list, so the SDK response cache holds the list. */
  toolsTtlMs?: number;
  /** Close each listen stream right after its ack (a proxy cutting long requests). */
  closeAfterAck?: boolean;
  /** Answer listen requests after the first with this JSON-RPC error code. */
  laterListenError?: number;
  /** Answer listen requests after the first with this HTTP status. */
  laterListenStatus?: number;
  /** Answer the first listen request (the SDK's own at connect) with this HTTP status. */
  firstListenStatus?: number;
  clientOptions?: ClientOptions;
  /** Advertise prompts with listChanged and answer prompts/list. */
  prompts?: boolean;
  /** Hold the first tools/list after a re-listen (the catch-up) this long. */
  delayCatchUpToolsListMs?: number;
  /** Extra HttpConnector options. */
  connectorOptions?: Record<string, unknown>;
  /** Build the connector from an HTTP server config instead, with these fields. */
  serverConfig?: Record<string, unknown>;
}

/**
 * A 2026-07-28 server on a real socket, answering with the wire shapes an
 * mcp-use server sends. Tests drop its `subscriptions/listen` streams the way
 * a restart, proxy timeout, or network blip does.
 */
async function fixture(options: FixtureOptions = {}) {
  const listens: Array<{
    id: string;
    filter: unknown;
    response: ServerResponse;
  }> = [];
  const listenWaiters: Array<() => void> = [];
  let toolNames = ["first"];
  let reorderToolKeys = false;
  let delayedCatchUp = false;

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const message = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const reply = (result: Record<string, unknown>) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
    };
    switch (message.method) {
      case "server/discover":
        return reply({
          supportedVersions: ["2026-07-28"],
          capabilities: {
            tools: { listChanged: true },
            ...(options.prompts && { prompts: { listChanged: true } }),
          },
          resultType: "complete",
          ttlMs: 0,
          cacheScope: "private",
          _meta: meta,
        });
      case "prompts/list":
        return reply({
          prompts: [{ name: "greet" }],
          resultType: "complete",
          ttlMs: 0,
          cacheScope: "private",
          _meta: meta,
        });
      case "tools/list": {
        // Snapshot now, answer later: a held reply carries the list as it
        // was when the request arrived.
        // `properties` is a free-form map, so its key order survives the SDK's
        // schema parse (fixed keys like `type` do not).
        const properties = reorderToolKeys
          ? { b: { type: "string" }, a: { type: "string" } }
          : { a: { type: "string" }, b: { type: "string" } };
        const tools = toolNames.map((name) => ({
          name,
          inputSchema: { type: "object", properties },
        }));
        if (
          options.delayCatchUpToolsListMs !== undefined &&
          listens.length >= 2 &&
          !delayedCatchUp
        ) {
          delayedCatchUp = true;
          await new Promise((resolve) =>
            setTimeout(resolve, options.delayCatchUpToolsListMs)
          );
        }
        return reply({
          tools,
          resultType: "complete",
          ttlMs: options.toolsTtlMs ?? 0,
          cacheScope: "private",
          _meta: meta,
        });
      }
      case "subscriptions/listen": {
        listens.push({
          id: String(message.id),
          filter: message.params?.notifications,
          response,
        });
        listenWaiters.splice(0).forEach((wake) => wake());
        const status =
          listens.length === 1
            ? options.firstListenStatus
            : options.laterListenStatus;
        if (status !== undefined) {
          response.writeHead(status).end();
          return;
        }
        if (listens.length > 1 && options.laterListenError !== undefined) {
          response.writeHead(200, { "content-type": "application/json" });
          response.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: message.id,
              error: { code: options.laterListenError, message: "nope" },
            })
          );
          return;
        }
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.write(
          `event: message\ndata: ${JSON.stringify({
            jsonrpc: "2.0",
            method: "notifications/subscriptions/acknowledged",
            params: {
              notifications: { toolsListChanged: true },
              _meta: { "io.modelcontextprotocol/subscriptionId": message.id },
            },
          })}\n\n`
        );
        if (options.closeAfterAck) setTimeout(() => response.destroy(), 20);
        return;
      }
      default:
        response.writeHead(202).end();
    }
  }

  const server = createServer((request, response) => {
    void handle(request, response).catch((error: Error) =>
      response.destroy(error)
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  const url = `http://127.0.0.1:${address.port}/mcp`;
  const connector = options.serverConfig
    ? createConnectorFromConfig({ url, timeout: 5000, ...options.serverConfig })
    : new HttpConnector(url, {
        timeout: 5000,
        ...(options.clientOptions && { clientOptions: options.clientOptions }),
        ...options.connectorOptions,
      });
  const notifications: string[] = [];
  connector.onNotification((notification) => {
    notifications.push(notification.method);
  });
  onTestFinished(async () => {
    try {
      await connector.disconnect();
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  /** Resolves once the server has seen `count` listen requests in total. */
  const listenCount = (count: number, timeoutMs = 5000) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(new Error(`expected ${count} listens, got ${listens.length}`)),
        timeoutMs
      );
      const check = () => {
        if (listens.length >= count) {
          clearTimeout(timer);
          resolve();
        } else listenWaiters.push(check);
      };
      check();
    });
  const notifyToolsChanged = (index: number) =>
    listens[index]!.response.write(
      `event: message\ndata: ${JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/tools/list_changed",
        params: {
          _meta: {
            "io.modelcontextprotocol/subscriptionId": listens[index]!.id,
          },
        },
      })}\n\n`
    );
  const start = async () => {
    await connector.connect();
    await connector.initialize();
    await listenCount(1);
  };

  return {
    connector,
    listens,
    listenCount,
    notifications,
    notifyToolsChanged,
    start,
    setTools: (names: string[]) => (toolNames = names),
    reorderToolKeys: () => (reorderToolKeys = true),
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("HTTP connector change notifications after a dropped listen stream", () => {
  it("re-opens subscriptions/listen and catches up past the SDK cache", async () => {
    const f = await fixture({ toolsTtlMs: 60_000 });
    await f.start();
    expect(f.connector.tools.map((tool) => tool.name)).toEqual(["first"]);

    // The stream drops, and the tool list changes while nobody is listening.
    f.setTools(["first", "added-during-gap"]);
    f.listens[0]!.response.destroy();

    await f.listenCount(2);
    expect(f.listens[1]!.filter).toEqual(f.listens[0]!.filter);
    await expect
      .poll(() => f.connector.tools.map((tool) => tool.name))
      .toEqual(["first", "added-during-gap"]);
    expect(f.notifications).toContain("notifications/tools/list_changed");

    // Notifications on the new stream reach the connector again.
    f.setTools(["first", "added-during-gap", "added-after"]);
    f.notifications.length = 0;
    f.notifyToolsChanged(1);
    await expect
      .poll(() => f.notifications)
      .toContain("notifications/tools/list_changed");
    await expect
      .poll(() => f.connector.tools.map((tool) => tool.name))
      .toContain("added-after");
  }, 15_000);

  it("calls the caller's own listChanged.onChanged with the caught-up list", async () => {
    const seen: string[][] = [];
    const f = await fixture({
      clientOptions: {
        listChanged: {
          tools: {
            autoRefresh: true,
            onChanged: (_error, tools) =>
              seen.push((tools ?? []).map((tool) => tool.name)),
          },
        },
      },
    });
    await f.start();

    f.setTools(["first", "added-during-gap"]);
    f.listens[0]!.response.destroy();

    await expect.poll(() => seen).toContainEqual(["first", "added-during-gap"]);
  }, 15_000);

  it("backs off when the server closes every stream right after the ack", async () => {
    const f = await fixture({ closeAfterAck: true });
    await f.start();

    await sleep(6500);
    // Backoff 1 s growing 1.5x, jittered to between half and full: at most
    // 5 re-listens in 6.5 s. Restarting at 1 s every time makes 6 or more.
    expect(f.listens.length).toBeLessThanOrEqual(6);
    // Nothing changed between streams, so nothing is announced.
    expect(f.notifications).not.toContain("notifications/tools/list_changed");
  }, 15_000);

  it.each([
    ["method not found (-32601)", { laterListenError: -32601 }],
    ["invalid params (-32602)", { laterListenError: -32602 }],
    ["HTTP 404", { laterListenStatus: 404 }],
    [
      "HTTP 401, which must not keep prompting for sign-in",
      { laterListenStatus: 401 },
    ],
  ] as const)(
    "stops re-listening on %s",
    async (_label, options) => {
      const f = await fixture(options);
      await f.start();

      f.listens[0]!.response.destroy();
      await f.listenCount(2);
      await sleep(4500);
      expect(f.listens).toHaveLength(2);
    },
    15_000
  );

  it("starts listening when the SDK's first listen at connect failed", async () => {
    const f = await fixture({ firstListenStatus: 503 });
    await f.connector.connect();
    await f.connector.initialize();
    await f.listenCount(2);

    f.setTools(["first", "added-later"]);
    f.notifyToolsChanged(1);
    await expect
      .poll(() => f.connector.tools.map((tool) => tool.name))
      .toContain("added-later");
  }, 15_000);

  it("survives a caller's onChanged that throws", async () => {
    const f = await fixture({
      clientOptions: {
        listChanged: {
          tools: {
            autoRefresh: true,
            onChanged: () => {
              throw new Error("caller bug");
            },
          },
        },
      },
    });
    await f.start();

    f.setTools(["first", "added-during-gap"]);
    f.listens[0]!.response.destroy();
    await f.listenCount(2);
    // vitest fails the run on an unhandled rejection from the catch-up.
    await sleep(1000);
  }, 15_000);

  it("does not announce a list that only changed its JSON key order", async () => {
    const f = await fixture();
    await f.start();

    f.reorderToolKeys();
    f.listens[0]!.response.destroy();
    await f.listenCount(2);
    await sleep(1000);
    expect(f.notifications).not.toContain("notifications/tools/list_changed");
  }, 15_000);

  it("does not announce prompts the caller already listed when nothing changed", async () => {
    const f = await fixture({ prompts: true });
    await f.start();
    await f.connector.listPrompts();

    f.listens[0]!.response.destroy();
    await f.listenCount(2);
    await sleep(1000);
    expect(f.notifications).not.toContain("notifications/prompts/list_changed");
  }, 15_000);

  it("lets a live list_changed win over a slower catch-up (caller's onChanged)", async () => {
    const seen: string[][] = [];
    const f = await fixture({
      delayCatchUpToolsListMs: 800,
      clientOptions: {
        listChanged: {
          tools: {
            autoRefresh: true,
            onChanged: (_error, tools) =>
              seen.push((tools ?? []).map((tool) => tool.name)),
          },
        },
      },
    });
    await f.start();
    f.setTools(["first", "gap"]);

    f.listens[0]!.response.destroy();
    await f.listenCount(2);
    // The catch-up request is held with ["first", "gap"]; a newer change
    // arrives live on the new stream and is delivered first.
    await sleep(100);
    f.setTools(["first", "gap", "live"]);
    f.notifyToolsChanged(1);

    await expect.poll(() => seen.at(-1)).toEqual(["first", "gap", "live"]);
    await sleep(1200);
    expect(seen.at(-1)).toEqual(["first", "gap", "live"]);
  }, 15_000);

  it.each([
    ["relisten: false", { relisten: false }],
    [
      "reconnectionOptions.maxRetries: 0",
      { reconnectionOptions: { maxRetries: 0 } },
    ],
  ])(
    "does not re-listen with %s",
    async (_label, connectorOptions) => {
      const f = await fixture({ connectorOptions });
      await f.start();

      f.listens[0]!.response.destroy();
      await sleep(2500);
      expect(f.listens).toHaveLength(1);
    },
    10_000
  );

  it("honors relisten: false from an MCPClient HTTP server config", async () => {
    const f = await fixture({ serverConfig: { relisten: false } });
    await f.start();

    f.listens[0]!.response.destroy();
    await sleep(2500);
    expect(f.listens).toHaveLength(1);
  }, 10_000);

  it("stops trying to re-listen after disconnect()", async () => {
    const f = await fixture();
    await f.start();
    // Pass-through spy: counts listen() calls without changing them.
    const listen = vi.spyOn(Client.prototype, "listen");
    onTestFinished(() => listen.mockRestore());

    await f.connector.disconnect();
    f.listens[0]!.response.destroy();

    await sleep(2500);
    expect(listen).not.toHaveBeenCalled();
    expect(f.listens).toHaveLength(1);
  }, 10_000);
});
