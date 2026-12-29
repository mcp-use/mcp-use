import {
  MCPClient,
  type CallToolOptions,
  type DetailedTask,
  type HttpServerConfig,
} from "@mcp-use/client";
import { TasksClientExtension } from "@modelcontextprotocol/client/ext/tasks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MCPServer, type StartedTask } from "../src/index.js";

const identity = { name: "tasks-client", version: "1.0.0" };
const text = (value: string) => ({
  content: [{ type: "text" as const, text: value }],
});

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/**
 * Connects the mcp-use client to a server whose `work` tool starts a task.
 * `intercept` can answer a request in place of the server.
 */
async function connect(
  options: Partial<HttpServerConfig> = {},
  intercept?: (
    method: string,
    signal: AbortSignal
  ) => Promise<Response | undefined> | undefined
) {
  const server = new MCPServer({
    ...identity,
    tasks: { defaultPollIntervalMs: 5 },
  });
  let onStart!: (task: StartedTask) => void;
  server.tool({ name: "work" }, async (_params, ctx) => {
    const task = await ctx.tasks.create();
    onStart(task);
    return task.result;
  });
  server.tool({ name: "direct" }, async () => text("Now"));
  server.tool({ name: "stuck" }, () => new Promise<never>(() => {}));
  cleanups.push(() => server.close());

  const client = new MCPClient({
    mcpServers: {
      test: {
        url: "http://localhost/mcp",
        fetch: async (url: string | URL, init?: RequestInit) => {
          const request = new Request(url, init);
          if (intercept && request.method === "POST") {
            const { method } = await request.clone().json();
            const response = await intercept(method, request.signal);
            if (response) return response;
          }
          return server.fetch(request);
        },
        ...options,
      },
    },
  });
  cleanups.push(() => client.close());
  const connection = await client.connect("test");
  return {
    connection,
    /** Calls `work` and returns once the tool has started its task. */
    async start(callOptions?: CallToolOptions) {
      const started = new Promise<StartedTask>((resolve) => {
        onStart = resolve;
      });
      const result = connection.callTool("work", {}, callOptions);
      result.catch(() => {});
      return { result, handle: (await started).handle };
    },
  };
}

const approval = {
  approval: {
    method: "elicitation/create" as const,
    params: {
      mode: "form" as const,
      message: "Send it?",
      requestedSchema: { type: "object" as const, properties: {} },
    },
  },
};

describe("MCP Tasks in @mcp-use/client", () => {
  it("returns the final result and reports progress", async () => {
    const updates: DetailedTask[] = [];
    const { start } = await connect();
    const { result, handle } = await start({
      onTask: (task) => updates.push(task),
    });
    await handle.status("Halfway");
    await vi.waitFor(() =>
      expect(updates.at(-1)).toMatchObject({
        status: "working",
        statusMessage: "Halfway",
      })
    );
    await handle.complete(text("Done"));

    expect(await result).toMatchObject(text("Done"));
    expect(updates.at(-1)?.status).toBe("completed");
  });

  it("reports the task ID even when the first poll fails", async () => {
    const { start } = await connect({}, async (method) => {
      if (method === "tasks/get") throw new Error("First poll failed");
      return undefined;
    });
    const onTask = vi.fn();
    const { result, handle } = await start({ onTask });
    await expect(result).rejects.toThrow("First poll failed");
    expect(onTask).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: handle.taskId, status: "working" })
    );
    expect(handle.signal.aborted).toBe(false);
  });

  it("rejects a terminal response that arrives after the total deadline", async () => {
    const tasks = new TasksClientExtension();
    const { start } = await connect({ clientOptions: { extensions: [tasks] } });
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const cancel = vi.spyOn(tasks, "cancel");
    vi.spyOn(tasks, "get").mockImplementation(async (taskId) => {
      clock.mockReturnValue(now + 101);
      return {
        taskId,
        status: "completed",
        result: text("Late"),
        createdAt: new Date(now).toISOString(),
        lastUpdatedAt: new Date(now + 101).toISOString(),
        ttlMs: 60000,
      };
    });
    try {
      const { result } = await start({ maxTotalTimeout: 100 });
      await expect(result).rejects.toThrow("Maximum total timeout exceeded");
      expect(cancel).toHaveBeenCalledOnce();
    } finally {
      clock.mockRestore();
    }
  });

  it("does not report a task when the tool answers directly", async () => {
    const onTask = vi.fn();
    const { connection } = await connect();
    expect(await connection.callTool("direct", {}, { onTask })).toMatchObject(
      text("Now")
    );
    expect(onTask).not.toHaveBeenCalled();
  });

  it("rejects with the task's error", async () => {
    const { start } = await connect();
    const { result, handle } = await start();
    await handle.fail({ code: -32603, message: "Disk full" });
    await expect(result).rejects.toMatchObject({
      code: -32603,
      message: "Disk full",
    });
  });

  it("routes a task's input to the per-call handler and keeps the connection default", async () => {
    const { start } = await connect({
      onElicitation: async () => ({ action: "decline" }),
    });
    const first = await start({
      onTaskElicitation: async () => ({ action: "accept", content: {} }),
    });
    expect(await first.handle.requireInput(approval)).toMatchObject({
      approval: { action: "accept" },
    });
    await first.handle.complete(text("Approved"));
    await first.result;

    const second = await start();
    expect(await second.handle.requireInput(approval)).toMatchObject({
      approval: { action: "decline" },
    });
    await second.handle.complete(text("Declined"));
    await second.result;
  });

  it("answers input requests once with the elicitation callback", async () => {
    const onElicitation = vi.fn(async () => {
      // Several polls pass while the user decides.
      await new Promise((resolve) => setTimeout(resolve, 40));
      return { action: "accept" as const, content: {} };
    });
    const { start } = await connect({ onElicitation });
    const { result, handle } = await start();
    const answers = await handle.requireInput(approval);
    expect(answers).toMatchObject({ approval: { action: "accept" } });
    await handle.complete(text("Sent"));

    expect(await result).toMatchObject(text("Sent"));
    expect(onElicitation).toHaveBeenCalledOnce();
    expect(onElicitation).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Send it?" })
    );
  });

  it("cancels the task when an input request cannot be answered", async () => {
    const { start } = await connect({
      onElicitation: async () => {
        throw new Error("User closed the dialog");
      },
    });
    const { result, handle } = await start();
    handle.requireInput(approval).catch(() => {});
    await expect(result).rejects.toThrow("User closed the dialog");
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("notices a finished task while an input request is open", async () => {
    const { start } = await connect({
      onElicitation: () => new Promise(() => {}),
    });
    const { result, handle } = await start();
    handle.requireInput(approval).catch(() => {});
    await handle.complete(text("Not needed"));
    expect(await result).toMatchObject(text("Not needed"));
  });

  it("cancels the task when the caller aborts", async () => {
    const controller = new AbortController();
    const { start } = await connect();
    const onTask = vi.fn();
    const { result, handle } = await start({
      signal: controller.signal,
      onTask,
    });
    // Before the first update, the client may not have the task ID yet.
    await vi.waitFor(() => expect(onTask).toHaveBeenCalled());
    controller.abort(new Error("Stopped by user"));
    await expect(result).rejects.toThrow("Stopped by user");
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("cancels the task when maxTotalTimeout passes", async () => {
    const { start } = await connect();
    const { result, handle } = await start({ maxTotalTimeout: 100 });
    await expect(result).rejects.toThrow("Maximum total timeout exceeded");
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("limits a slow poll to maxTotalTimeout and cancels the task", async () => {
    const { start } = await connect({}, (method, signal) =>
      method === "tasks/get"
        ? new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason))
          )
        : undefined
    );
    const startedAt = Date.now();
    const { result, handle } = await start({
      timeout: 10_000,
      maxTotalTimeout: 200,
    });
    await expect(result).rejects.toThrow("Maximum total timeout exceeded");
    expect(Date.now() - startedAt).toBeLessThan(3000);
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("limits a tool that has not answered to maxTotalTimeout", async () => {
    const { connection } = await connect();
    await expect(
      connection.callTool(
        "stuck",
        {},
        { timeout: 10_000, maxTotalTimeout: 100 }
      )
    ).rejects.toMatchObject({ code: "REQUEST_TIMEOUT" });
  });

  it("retries a cancel that needed a new sign-in", async () => {
    let cancels = 0;
    const { connection, start } = await connect({}, async (method) =>
      method === "tasks/cancel" && ++cancels === 1
        ? new Response(null, { status: 401 })
        : undefined
    );
    // Stands in for the HTTP connector completing an interactive sign-in.
    vi.spyOn(
      connection.connector as unknown as {
        executeRequest: <T>(operation: () => Promise<T>) => Promise<T>;
      },
      "executeRequest"
    ).mockImplementation((operation) => operation().catch(operation));
    const { result, handle } = await start({ maxTotalTimeout: 100 });
    await expect(result).rejects.toThrow("Maximum total timeout exceeded");
    expect(cancels).toBe(2);
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("follows tasks when the caller declares the capability manually", async () => {
    const extensions = Object.freeze({ "io.modelcontextprotocol/tasks": {} });
    const { start } = await connect({
      clientOptions: { capabilities: { extensions } },
    });
    const onTask = vi.fn();
    const { result, handle } = await start({ onTask });
    await handle.complete(text("Done"));
    expect(await result).toMatchObject(text("Done"));
    expect(onTask).toHaveBeenCalledWith(
      expect.objectContaining({ status: "completed" })
    );
  });

  it("cancels when the input callback rejects after a poll fails", async () => {
    let rejectInput: ((error: Error) => void) | undefined;
    const { start } = await connect(
      {
        onElicitation: () =>
          new Promise((_, reject) => {
            rejectInput = reject;
          }),
      },
      async (method) => {
        if (method === "tasks/get" && rejectInput)
          throw new Error("Poll failed");
        return undefined;
      }
    );
    const { result, handle } = await start();
    handle.requireInput(approval).catch(() => {});
    await expect(result).rejects.toThrow(/Poll failed/);
    expect(handle.signal.aborted).toBe(false);
    rejectInput!(new Error("Dialog closed"));
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("cancels when a progress callback throws", async () => {
    const { start } = await connect();
    const { result, handle } = await start({
      onTask: () => {
        throw new Error("Progress failed");
      },
    });
    await expect(result).rejects.toThrow("Progress failed");
    await vi.waitFor(() => expect(handle.signal.aborted).toBe(true));
  });

  it("cancels when an async progress callback rejects", async () => {
    const { start } = await connect();
    const { result, handle } = await start({
      onTask: async () => {
        throw new Error("Progress rejected");
      },
    });
    await expect(result).rejects.toThrow("Progress rejected");
    expect(handle.signal.aborted).toBe(true);
  });

  it("honors the deadline while awaiting progress", async () => {
    const { start } = await connect();
    const { result, handle } = await start({
      maxTotalTimeout: 150,
      onTask: () => new Promise(() => {}),
    });
    await expect(result).rejects.toThrow("Maximum total timeout exceeded");
    expect(handle.signal.aborted).toBe(true);
  });

  it("allows aborting while an async progress callback is pending", async () => {
    const { start } = await connect();
    const controller = new AbortController();
    const onTask = vi.fn(() => new Promise<void>(() => {}));
    const { result, handle } = await start({
      signal: controller.signal,
      onTask,
    });
    await vi.waitFor(() => expect(onTask).toHaveBeenCalled());
    controller.abort(new Error("Stop progress"));
    await expect(result).rejects.toThrow("Stop progress");
    expect(handle.signal.aborted).toBe(true);
  });

  it("uses a Tasks extension that the caller installed", async () => {
    const tasks = new TasksClientExtension();
    const { start } = await connect({ clientOptions: { extensions: [tasks] } });
    let taskId = "";
    const { result, handle } = await start({
      onTask: (task) => (taskId = task.taskId),
    });
    await handle.complete(text("Done"));
    expect(await result).toMatchObject(text("Done"));
    expect(await tasks.get(taskId)).toMatchObject({ status: "completed" });
  });

  it("supports tasks again after reconnecting", async () => {
    const { connection, start } = await connect();
    await connection.connector.disconnect();
    await connection.connector.connect();
    const { result, handle } = await start();
    await handle.complete(text("Done"));
    expect(await result).toMatchObject(text("Done"));
  });
});
