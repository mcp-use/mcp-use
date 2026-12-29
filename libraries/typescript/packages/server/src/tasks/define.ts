import type { TaskHandle } from "@modelcontextprotocol/server/ext/tasks";
import type { CallToolResult } from "@modelcontextprotocol/server";

import type { OAuthProxyStorage } from "../oauth/proxy/storage.js";

/**
 * Key-value operations used by MCP Tasks. Expiry is in seconds. The store
 * must implement `add` atomically so only the first result or answer wins.
 *
 * @experimental
 */
export type TasksStore = Pick<OAuthProxyStorage, "get" | "set" | "add">;

/**
 * MCP Tasks options for the `tasks` field of the server configuration.
 *
 * Experimental: MCP Tasks may change in a minor release.
 *
 * @experimental
 */
export interface TasksOptions {
  /**
   * Store for task state, shared by every instance of the server. Use an
   * adapter from `mcp-use/oauth/storage`.
   *
   * Values are stored as plain JSON, including task results and user input.
   *
   * @defaultValue A separate in-memory store per server. Tasks are lost on
   * restart and cannot be read by other instances.
   */
  store?: TasksStore;
  /**
   * How long a task and its result are kept after creation, in milliseconds.
   *
   * @defaultValue `86_400_000` (24 hours)
   */
  defaultTtlMs?: number;
  /**
   * How often clients are asked to poll a task, in milliseconds.
   *
   * @defaultValue `5_000`
   */
  defaultPollIntervalMs?: number;
}

/**
 * Per-task options for {@link TaskContext.create}.
 *
 * @experimental
 */
export interface CreateTaskOptions {
  /** How long this task is kept after creation, in milliseconds. */
  ttlMs?: number;
  /** How often clients are asked to poll this task, in milliseconds. */
  pollIntervalMs?: number;
}

/**
 * The result a tool returns to answer with a task instead of a finished
 * result. Get it from {@link StartedTask.result}.
 *
 * @experimental
 */
export type TaskResult = CallToolResult & {
  /** Marks the result as a task. */
  resultType: "task";
  /** Identifies the task in `tasks/get`, `tasks/update` and `tasks/cancel`. */
  taskId: string;
};

/**
 * A task created by {@link TaskContext.create}.
 *
 * @experimental
 */
export interface StartedTask {
  /** Task ID. Pass it to a queue or worker that finishes the task later. */
  readonly taskId: string;
  /**
   * Reports progress, asks for input, and finishes the task. Reading it
   * starts checking storage for cancellation, so leave it alone when another
   * process does the work.
   */
  readonly handle: TaskHandle;
  /** Return this from the tool callback. */
  readonly result: TaskResult;
}

/**
 * Task support on a tool callback's context, as `ctx.tasks`.
 *
 * @experimental
 */
export interface TaskContext {
  /**
   * Creates a task for the current tool call. The task belongs to the
   * signed-in user, and only that user can read, answer or cancel it. When
   * the access token names no user, it belongs to the OAuth client.
   *
   * mcp-use stores the task's state but does not run the work. Start the work
   * without awaiting it, then return `result`.
   *
   * @param options - Overrides for this task.
   * @returns The task, with a handle for the code that does the work.
   * @throws A `-32021` protocol error when the client does not support Tasks.
   * Check `ctx.client.extension("io.modelcontextprotocol/tasks")` first to
   * answer those clients another way.
   * @throws When the server has no `tasks` option.
   *
   * @example
   * ```ts
   * server.tool({ name: "report" }, async (_params, ctx) => {
   *   const { handle, result } = await ctx.tasks.create();
   *   void buildReport(handle.signal).then(
   *     (text) => handle.complete({ content: [{ type: "text", text }] }),
   *     (error) => handle.fail({ code: -32603, message: String(error) })
   *   );
   *   return result;
   * });
   * ```
   */
  create(options?: CreateTaskOptions): Promise<StartedTask>;
}

/**
 * Access to tasks outside a tool callback, as `server.tasks`.
 *
 * @experimental
 */
export interface ServerTasks {
  /**
   * Opens a task by ID, for example in a queue consumer or webhook that
   * finishes work a tool started. It needs the same `tasks.store` as the
   * server that created the task.
   *
   * It does not check who owns the task: never pass an ID from a user.
   *
   * @param taskId - {@link StartedTask.taskId} of the task.
   * @returns The task's handle.
   * @throws When the server is closed or the task is missing or expired.
   */
  handle(taskId: string): Promise<TaskHandle>;
}

/** @internal Checks a duration option from an untyped call site. */
export function assertDuration(value: unknown, name: string): void {
  if (
    value !== undefined &&
    !(Number.isSafeInteger(value) && Number(value) > 0)
  )
    throw new TypeError(`${name} must be a positive integer of milliseconds`);
}
