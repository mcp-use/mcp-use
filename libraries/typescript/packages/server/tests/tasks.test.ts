import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import {
  TasksClientExtension,
  type DetailedTask,
} from "@modelcontextprotocol/client/ext/tasks";
import type { OAuthMetadata } from "@modelcontextprotocol/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  MCPServer,
  registerViews,
  type StartedTask,
  type TasksOptions,
} from "../src/index.js";
import { oauthCustomProvider } from "../src/oauth/index.js";
import { memoryStorage } from "../src/oauth/storage.js";

const identity = { name: "tasks", version: "1.0.0" };
const text = (value: string) => ({
  content: [{ type: "text" as const, text: value }],
});

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** Connects an SDK client that supports Tasks and the given input requests. */
async function connect(
  server: { fetch: MCPServer["fetch"] },
  options: {
    token?: string;
    elicitation?: boolean;
    sampling?: { tools: Record<string, never> };
  } = {}
) {
  const tasks = new TasksClientExtension();
  const client = new Client(identity, {
    versionNegotiation: { mode: { pin: "2026-07-28" } },
    extensions: [tasks],
    capabilities: {
      ...(options.elicitation && { elicitation: { form: {} } }),
      ...(options.sampling && { sampling: options.sampling }),
    },
  });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      fetch: (url, init) => {
        const request = new Request(url, init);
        if (options.token !== undefined)
          request.headers.set("authorization", `Bearer ${options.token}`);
        return server.fetch(request);
      },
    })
  );
  cleanups.push(() => client.close());
  return tasks;
}

/** A server whose `work` tool hands its started task to the test. */
function taskServer(tasks: TasksOptions = {}) {
  const started: StartedTask[] = [];
  const server = new MCPServer({ ...identity, tasks });
  server.tool({ name: "work" }, async (_params, ctx) => {
    const task = await ctx.tasks.create();
    started.push(task);
    return task.result;
  });
  cleanups.push(() => server.close());
  return { server, started };
}

async function startTask(client: TasksClientExtension, name = "work") {
  const outcome = await client.callTool({ name });
  if (outcome.kind !== "task") throw new Error("expected a task");
  return outcome.task.taskId;
}

describe("MCP Tasks", () => {
  it("reports progress and then the result", async () => {
    const { server, started } = taskServer();
    const client = await connect(server);
    const id = await startTask(client);
    expect(await client.get(id)).toMatchObject({
      status: "working",
      ttlMs: 86_400_000,
      pollIntervalMs: 5000,
    });

    await started[0]!.handle.status("Halfway");
    expect(await client.get(id)).toMatchObject({
      status: "working",
      statusMessage: "Halfway",
    });

    await started[0]!.handle.complete(text("done"));
    expect(await client.get(id)).toMatchObject({
      status: "completed",
      result: { content: [{ type: "text", text: "done" }] },
    });
  });

  it("orders progress from concurrent handles even when the first write is slow", async () => {
    const storage = memoryStorage();
    const { server, started } = taskServer({
      store: {
        ...storage,
        async set(key, value, ttl) {
          if (
            key.endsWith(":status") &&
            JSON.parse(value).message === "First"
          ) {
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
          return storage.set(key, value, ttl);
        },
      },
    });
    const client = await connect(server);
    const id = await startTask(client);
    const other = await server.tasks.handle(id);
    await Promise.all([
      started[0]!.handle.status("First"),
      other.status("Second"),
    ]);
    expect((await client.get(id)).statusMessage).toBe("Second");
  });

  it("reports a failure", async () => {
    const { server, started } = taskServer();
    const client = await connect(server);
    const id = await startTask(client);
    await started[0]!.handle.fail({ code: -32603, message: "No disk space" });
    expect(await client.get(id)).toMatchObject({
      status: "failed",
      statusMessage: "No disk space",
      error: { code: -32603, message: "No disk space" },
    });
  });

  it("finishes tasks from tools with an outputSchema and middleware", async () => {
    const server = new MCPServer({ ...identity, tasks: {} });
    cleanups.push(() => server.close());
    server.use("mcp:tools/call", (_ctx, next) => next());
    server.tool(
      { name: "sum", outputSchema: z.object({ total: z.number() }) },
      async (_params, ctx) => {
        const { handle, result } = await ctx.tasks.create();
        await handle.complete({ content: [], structuredContent: { total: 7 } });
        return result;
      }
    );
    const client = await connect(server);
    expect(await client.get(await startTask(client, "sum"))).toMatchObject({
      status: "completed",
      result: { structuredContent: { total: 7 } },
    });
  });

  it("attaches the tool's view to the finished result only", async () => {
    const server = new MCPServer({ ...identity, tasks: {} });
    cleanups.push(() => server.close());
    server.tool(
      { name: "show", outputSchema: z.object({}), view: { name: "card" } },
      async (_params, ctx) => {
        const { handle, result } = await ctx.tasks.create();
        await handle.complete({ content: [], structuredContent: {} });
        return result;
      }
    );
    server[registerViews](
      { card: { kind: "inline", js: "console.log(1)", css: "" } },
      { buildId: "b1" }
    );
    const client = await connect(server);
    const outcome = await client.callTool({ name: "show" });
    if (outcome.kind !== "task") throw new Error("expected a task");
    expect(JSON.stringify(outcome.task)).not.toContain("ui://");
    const task = await client.get(outcome.task.taskId);
    expect(JSON.stringify(task)).toContain("ui://views/card.html?v=b1");
  });

  it("refuses clients that do not support Tasks", async () => {
    const { server, started } = taskServer();
    const client = new Client(identity, {
      versionNegotiation: { mode: { pin: "2026-07-28" } },
    });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
        fetch: (url, init) => server.fetch(new Request(url, init)),
      })
    );
    cleanups.push(() => client.close());
    await expect(client.callTool({ name: "work" })).rejects.toMatchObject({
      code: -32021,
    });
    expect(started).toEqual([]);
  });

  it("does not offer Tasks unless the server turns them on", async () => {
    const server = new MCPServer(identity);
    cleanups.push(() => server.close());
    server.tool({ name: "work" }, async (_params, ctx) => {
      const { result } = await ctx.tasks.create();
      return result;
    });
    const client = await connect(server);
    expect(
      client.client.getServerCapabilities()?.extensions?.[
        "io.modelcontextprotocol/tasks"
      ]
    ).toBeUndefined();
    expect(await client.callTool({ name: "work" })).toMatchObject({
      kind: "result",
      result: { isError: true },
    });
    await expect(server.tasks.handle("any")).rejects.toThrow("tasks: {}");
  });

  it("rejects invalid options when the server is created", () => {
    const create = (options: object) => () =>
      new MCPServer({ ...identity, ...options });
    expect(create({ tasks: { defaultTtlMs: null } })).toThrow(TypeError);
    expect(create({ tasks: { defaultTtlMs: 0 } })).toThrow(TypeError);
    const { get, set } = memoryStorage();
    expect(create({ tasks: { store: { get, set } } })).toThrow(TypeError);
    expect(create({ tasks: { store: null } })).toThrow(TypeError);
  });
});

describe("MCP Tasks across instances", () => {
  it("rejects task handles after closing even if Tasks never started", async () => {
    const { server } = taskServer();
    await server.close();
    await expect(server.tasks.handle("any")).rejects.toThrow(
      "server after it has closed"
    );
  });

  it("shares tasks through tasks.store with just get, set and add", async () => {
    const { get, set, add } = memoryStorage();
    const store = { get, set, add };
    const a = taskServer({ store });
    const b = taskServer({ store });
    const id = await startTask(await connect(a.server));

    const handle = await b.server.tasks.handle(id);
    await handle.complete(text("from b"));

    const client = await connect(a.server);
    expect(await client.get(id)).toMatchObject({
      status: "completed",
      result: { content: [{ type: "text", text: "from b" }] },
    });
  });

  it("keeps tasks local to each server by default", async () => {
    const a = taskServer();
    const b = taskServer();
    const id = await startTask(await connect(a.server));
    await expect(b.server.tasks.handle(id)).rejects.toThrow("does not exist");
    await expect(a.server.tasks.handle(id)).resolves.toMatchObject({
      taskId: id,
    });
  });

  it("aborts the work when another instance cancels the task", async () => {
    const store = memoryStorage();
    const a = taskServer({ store });
    const b = taskServer({ store });
    const id = await startTask(await connect(a.server));
    const { signal } = a.started[0]!.handle;
    expect(signal.aborted).toBe(false);

    const other = await connect(b.server);
    await other.cancel(id);
    await vi.waitFor(() => expect(signal.aborted).toBe(true), 5000);

    // A cancelled task stays cancelled when the work finishes anyway.
    await a.started[0]!.handle.complete(text("too late"));
    expect((await other.get(id)).status).toBe("cancelled");
  });

  it("keeps the result when a cancel arrives after it", async () => {
    const { server, started } = taskServer();
    const client = await connect(server);
    const id = await startTask(client);
    await started[0]!.handle.complete(text("done"));
    await client.cancel(id);
    expect((await client.get(id)).status).toBe("completed");
  });

  it("forgets a task when its time is up", async () => {
    const { server, started } = taskServer({ defaultTtlMs: 300 });
    const client = await connect(server);
    const id = await startTask(client);
    const { signal } = started[0]!.handle;
    expect((await client.get(id)).status).toBe("working");
    await vi.waitFor(() => expect(signal.aborted).toBe(true), 2000);
    await expect(client.get(id)).rejects.toMatchObject({ code: -32602 });
  });
});

describe("MCP Tasks that ask for input", () => {
  const ask = (message: string) => ({
    method: "elicitation/create" as const,
    params: {
      mode: "form" as const,
      message,
      requestedSchema: { type: "object" as const, properties: {} },
    },
  });
  const accept = (name: string) => ({
    action: "accept" as const,
    content: { name },
  });

  it("collects answers sent to another instance", async () => {
    const store = memoryStorage();
    const a = taskServer({ store });
    const b = taskServer({ store });
    const id = await startTask(await connect(a.server, { elicitation: true }));
    const answers = a.started[0]!.handle.requireInput({
      first: ask("First?"),
      last: ask("Last?"),
    });

    const client = await connect(b.server);
    const pending = async (): Promise<string[]> => {
      const task: DetailedTask = await client.get(id);
      return task.status === "input_required"
        ? Object.keys(task.inputRequests).sort()
        : [];
    };
    await vi.waitFor(async () =>
      expect(await pending()).toEqual(["first", "last"])
    );

    await expect(
      client.update(id, { first: { action: "maybe" } } as never)
    ).rejects.toMatchObject({ code: -32602 });
    await client.update(id, { first: accept("Ada") });
    expect(await pending()).toEqual(["last"]);
    // The first answer to a question counts.
    await client.update(id, { first: accept("Eve"), last: accept("Byron") });

    expect(await answers).toEqual({
      first: accept("Ada"),
      last: accept("Byron"),
    });
    expect((await client.get(id)).status).toBe("working");
  });

  it("stops waiting when the task is cancelled", async () => {
    const { server, started } = taskServer();
    const client = await connect(server, { elicitation: true });
    const id = await startTask(client);
    const answers = started[0]!.handle.requireInput({ ok: ask("OK?") });
    const outcome = expect(answers).rejects.toThrow("was cancelled");
    await client.cancel(id);
    await outcome;
  });

  it("refuses input the client cannot give, reused keys, and overlap", async () => {
    const { server, started } = taskServer();
    const plain = await connect(server);
    await startTask(plain);
    await expect(
      started[0]!.handle.requireInput({ ok: ask("OK?") })
    ).rejects.toThrow("did not declare the capability");

    const client = await connect(server, { elicitation: true });
    const id = await startTask(client);
    const { handle } = started[1]!;
    const first = handle.requireInput({ ok: ask("OK?") });
    await vi.waitFor(async () =>
      expect((await client.get(id)).status).toBe("input_required")
    );
    await expect(handle.requireInput({ other: ask("Other?") })).rejects.toThrow(
      "already waiting"
    );
    await client.update(id, { ok: accept("yes") });
    await first;
    await expect(
      handle.requireInput({ next: ask("Next?"), ok: ask("OK?") })
    ).rejects.toThrow("already used");
    // The refused call did not use up its other key.
    const next = handle.requireInput({ next: ask("Next?") });
    await vi.waitFor(async () =>
      expect(await client.get(id)).toMatchObject({
        status: "input_required",
        inputRequests: { next: { method: "elicitation/create" } },
      })
    );
    await client.update(id, { next: accept("later") });
    expect(await next).toEqual({ next: accept("later") });
  });

  it("lets only one of several simultaneous requests ask", async () => {
    const store = memoryStorage();
    const a = taskServer({ store });
    const b = taskServer({ store });
    const client = await connect(a.server, { elicitation: true });
    const id = await startTask(client);
    const other = await b.server.tasks.handle(id);
    const calls = [
      a.started[0]!.handle.requireInput({ one: ask("One?") }),
      other.requireInput({ two: ask("Two?") }),
    ];
    const outcomes = Promise.allSettled(calls);
    await expect(Promise.race(calls)).rejects.toThrow("already waiting");

    const task = await client.get(id);
    if (task.status !== "input_required") throw new Error("expected a request");
    const [key, ...others] = Object.keys(task.inputRequests);
    expect(others).toEqual([]);
    await client.update(id, { [key!]: accept("yes") });
    expect(
      (await outcomes).filter(({ status }) => status === "fulfilled")
    ).toEqual([{ status: "fulfilled", value: { [key!]: accept("yes") } }]);
  });

  it("accepts a sampling answer that uses a tool", async () => {
    const { server, started } = taskServer();
    const client = await connect(server, { sampling: { tools: {} } });
    const id = await startTask(client);
    const answers = started[0]!.handle.requireInput({
      plan: {
        method: "sampling/createMessage",
        params: {
          messages: [{ role: "user", content: { type: "text", text: "Go" } }],
          maxTokens: 100,
          tools: [{ name: "search", inputSchema: { type: "object" } }],
        },
      },
    });
    await vi.waitFor(async () =>
      expect((await client.get(id)).status).toBe("input_required")
    );
    const plan = {
      role: "assistant" as const,
      model: "test-model",
      stopReason: "toolUse",
      content: [
        { type: "tool_use" as const, id: "1", name: "search", input: {} },
      ],
    };
    // The SDK's `InputResponse` type leaves out tool use; its schema allows it.
    await client.update(id, { plan } as never);
    expect(await answers).toEqual({ plan });
  });
});

describe("MCP Tasks ownership", () => {
  /** Tokens are user names. Every user comes from the same OAuth client. */
  function authServer(mixedAuth = false) {
    const oauth = oauthCustomProvider<{ id: string }>({
      resource: "http://localhost/mcp",
      createTokenVerifier: (resource) => ({
        verifyAccessToken: async (token) => ({
          token,
          clientId: "shared-client",
          scopes: ["work"],
          expiresAt: Date.now() / 1000 + 600,
          resource,
        }),
      }),
      oauthMetadata: { issuer: "https://idp.example.test" } as OAuthMetadata,
      mapAuthInfo: ({ token }) => ({
        user: { id: token },
        payload: { iss: "https://idp.example.test", sub: token },
        permissions: [],
      }),
    });
    const server = new MCPServer({
      ...identity,
      oauth,
      mixedAuth,
      tasks: {},
    });
    server.tool(
      {
        name: "work",
        ...(mixedAuth && {
          securitySchemes: [
            { type: "noauth" },
            { type: "oauth2", scopes: ["work"] },
          ],
        }),
      },
      async (_params, ctx) => (await ctx.tasks.create()).result
    );
    cleanups.push(() => server.close());
    return server;
  }

  it("hides a task from other users of the same OAuth client", async () => {
    const server = authServer();
    const alice = await connect(server, { token: "alice" });
    const bob = await connect(server, { token: "bob" });
    const id = await startTask(alice);

    const notFound = {
      code: -32602,
      message: expect.stringContaining("not found"),
    };
    await expect(bob.get(id)).rejects.toMatchObject(notFound);
    await expect(bob.cancel(id)).rejects.toMatchObject(notFound);
    await expect(bob.update(id, {})).rejects.toMatchObject(notFound);
    expect((await alice.get(id)).status).toBe("working");
  });

  it("lets signed-out callers follow only their own tasks", async () => {
    const server = authServer(true);
    const signedOut = await connect(server);
    const own = await startTask(signedOut);
    expect((await signedOut.get(own)).status).toBe("working");

    const alice = await connect(server, { token: "alice" });
    const hers = await startTask(alice);
    const notFound = { code: -32602 };
    await expect(signedOut.get(hers)).rejects.toMatchObject(notFound);
    await expect(signedOut.update(hers, {})).rejects.toMatchObject(notFound);
    await expect(signedOut.cancel(hers)).rejects.toMatchObject(notFound);
    expect((await alice.get(hers)).status).toBe("working");

    await signedOut.update(own, {});
    await signedOut.cancel(own);
    expect((await signedOut.get(own)).status).toBe("cancelled");
  });
});
