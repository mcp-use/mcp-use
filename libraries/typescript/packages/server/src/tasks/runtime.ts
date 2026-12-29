/**
 * MCP Tasks runtime: the SDK's Tasks extension over a key-value store.
 * Loaded lazily the first time a server with `tasks` handles a request.
 *
 * The store has no compare-and-set, so each fact about a task has its own
 * key and the facts that can race are written with the atomic `add`:
 *
 * - `<id>`: the task, written once
 * - `<id>:end`: the final status; the first writer wins
 * - `<id>:status`: the latest progress message
 * - `<id>:input:<n>`: the nth set of input requests, written once the set
 *   before it is answered; the first writer wins
 * - `<id>:answer:<key>`: the first answer to an input request
 *
 * @internal
 */

import {
  INVALID_PARAMS,
  ProtocolError,
  isSpecType,
  type CallToolResult,
  type ClientCapabilities,
  type ServerContext,
} from "@modelcontextprotocol/server";
import {
  TasksExtension,
  type CreateTaskParams,
  type DetailedTask,
  type InputRequest,
  type InputRequests,
  type InputResponse,
  type InputResponses,
  type Task,
  type TaskAccess,
  type TaskHandle,
  type TaskStore,
} from "@modelcontextprotocol/server/ext/tasks";

import { memoryStorage } from "../oauth/proxy/storage.js";
import { principalOf } from "../principal.js";
import {
  assertDuration,
  type CreateTaskOptions,
  type StartedTask,
  type TaskResult,
  type TasksOptions,
  type TasksStore,
} from "./define.js";

const PREFIX = "mcp-use:tasks:";
/** How often a running task checks whether another instance cancelled it. */
const CANCEL_CHECK_MS = 2000;
/** How often `requireInput` checks for answers sent to another instance. */
const INPUT_CHECK_MS = 1000;

interface TaskRecord {
  taskId: string;
  tool?: string;
  principal?: string;
  clientCapabilities: ClientCapabilities;
  createdAt: number;
  expiresAt: number;
  ttlMs: number;
  pollIntervalMs?: number;
}

type EndRecord = { at: number } & (
  | { status: "completed"; result: CallToolResult }
  | {
      status: "failed";
      error: { code: number; message: string; data?: unknown };
    }
  | { status: "cancelled" }
);

interface StatusRecord {
  at: number;
  message: string;
}

interface InputRecord {
  at: number;
  requests: InputRequests;
}

interface AnswerRecord {
  at: number;
  response: InputResponse;
}

/** Applies what the tool adds to every finished result, such as its view. */
type FinishResult = (tool: string, result: CallToolResult) => CallToolResult;

/** Whether the creating client can answer this kind of input request. */
function canAnswer(request: InputRequest, caps: ClientCapabilities): boolean {
  if (request.method === "roots/list") return caps.roots !== undefined;
  if (request.method === "sampling/createMessage") {
    const { tools, toolChoice } = request.params;
    return tools === undefined && toolChoice === undefined
      ? caps.sampling !== undefined
      : caps.sampling?.tools !== undefined;
  }
  const { elicitation } = caps;
  if (elicitation === undefined) return false;
  if (request.params.mode === "url") return elicitation.url !== undefined;
  // A bare `elicitation: {}` means form mode.
  return elicitation.form !== undefined || elicitation.url === undefined;
}

function isValidAnswer(request: InputRequest, response: unknown): boolean {
  switch (request.method) {
    case "elicitation/create":
      return isSpecType.ElicitResult(response);
    case "sampling/createMessage":
      return isSpecType.CreateMessageResultWithTools(response);
    case "roots/list":
      return isSpecType.ListRootsResult(response);
    default:
      return false;
  }
}

class KeyValueTaskStore implements TaskStore {
  readonly #storage: TasksStore;
  readonly #finish: FinishResult;
  /** Callbacks that wake local handles when their task changes. */
  readonly #listeners = new Map<string, Set<() => void>>();
  /** Serialize progress across handles for the same task on this server. */
  readonly #progressWrites = new Map<string, Promise<void>>();
  readonly #closed = new AbortController();

  constructor(storage: TasksStore, finish: FinishResult) {
    this.#storage = storage;
    this.#finish = finish;
  }

  close(): void {
    this.#closed.abort(new Error("The server closed"));
    for (const id of this.#listeners.keys()) this.#notify(id);
  }

  async create(params: CreateTaskParams): Promise<Task> {
    assertDuration(params.ttlMs, "ttlMs");
    assertDuration(params.pollIntervalMs, "pollIntervalMs");
    const now = Date.now();
    const ttlMs = params.ttlMs!;
    const tool = params.context?.tool;
    const task: TaskRecord = {
      taskId: crypto.randomUUID(),
      ...(typeof tool === "string" && { tool }),
      ...(params.principal !== undefined && { principal: params.principal }),
      clientCapabilities: params.clientCapabilities ?? {},
      createdAt: now,
      expiresAt: now + ttlMs,
      ttlMs,
      ...(params.pollIntervalMs !== undefined && {
        pollIntervalMs: params.pollIntervalMs,
      }),
    };
    await this.#storage.set(
      PREFIX + task.taskId,
      JSON.stringify(task),
      Math.ceil(ttlMs / 1000)
    );
    return { ...this.#snapshot(task, now), status: "working" };
  }

  async get(
    taskId: string,
    access?: TaskAccess
  ): Promise<DetailedTask | undefined> {
    const task = await this.#owned(taskId, access);
    if (task === undefined) return undefined;
    const [end, status, inputs] = await Promise.all([
      this.#end(taskId),
      this.#read<StatusRecord>(`${taskId}:status`),
      this.#inputs(taskId),
    ]);
    const input = inputs.at(-1);
    const updatedAt = Math.max(
      task.createdAt,
      status?.at ?? 0,
      input?.at ?? 0,
      end?.at ?? 0
    );
    const base = {
      ...this.#snapshot(task, updatedAt),
      ...(status !== undefined && { statusMessage: status.message }),
    };
    if (end !== undefined) {
      if (end.status === "completed")
        return { ...base, status: "completed", result: end.result };
      if (end.status === "failed")
        return {
          ...base,
          status: "failed",
          statusMessage: end.error.message,
          error: end.error,
        };
      return { ...base, status: "cancelled" };
    }
    if (input === undefined) return { ...base, status: "working" };
    const answers = await this.#answers(taskId, input.requests);
    const answeredAt = Math.max(
      updatedAt,
      ...[...answers.values()].map(({ at }) => at)
    );
    base.lastUpdatedAt = new Date(answeredAt).toISOString();
    const inputRequests = Object.fromEntries(
      Object.entries(input.requests).filter(([key]) => !answers.has(key))
    );
    return Object.keys(inputRequests).length === 0
      ? { ...base, status: "working" }
      : { ...base, status: "input_required", inputRequests };
  }

  async update(
    taskId: string,
    inputResponses: InputResponses,
    access?: TaskAccess
  ): Promise<boolean> {
    const task = await this.#owned(taskId, access);
    if (task === undefined) return false;
    const [end, inputs] = await Promise.all([
      this.#end(taskId),
      this.#inputs(taskId),
    ]);
    const input = inputs.at(-1);
    if (end !== undefined || input === undefined) return true;
    const answers = Object.entries(inputResponses).filter(([key]) =>
      Object.hasOwn(input.requests, key)
    );
    for (const [key, response] of answers) {
      const request = input.requests[key]!;
      if (!isValidAnswer(request, response))
        throw new ProtocolError(
          INVALID_PARAMS,
          `inputResponses["${key}"] is not a valid ${request.method} result`
        );
    }
    await Promise.all(
      answers.map(([key, response]) =>
        this.#add(task, `:answer:${key}`, { at: Date.now(), response })
      )
    );
    this.#notify(taskId);
    return true;
  }

  async cancel(taskId: string, access?: TaskAccess): Promise<boolean> {
    const task = await this.#owned(taskId, access);
    if (task === undefined) return false;
    await this.#settle(task, { status: "cancelled", at: Date.now() });
    return true;
  }

  /** Reads a task to work on, with its final status when it has one. */
  async load(taskId: string): Promise<{ task: TaskRecord; end?: EndRecord }> {
    const [task, end] = await Promise.all([
      this.#task(taskId),
      this.#end(taskId),
    ]);
    if (task === undefined)
      throw new Error(`Task "${taskId}" does not exist or has expired`);
    return { task, ...(end !== undefined && { end }) };
  }

  /** The handle for a task that this process works on. */
  handle({ task, end }: { task: TaskRecord; end?: EndRecord }): TaskHandle {
    const { taskId } = task;
    const abort = new AbortController();
    if (end === undefined) this.#watch(task, abort);
    else if (end.status === "cancelled") abort.abort(cancelled(taskId));
    const running = async (): Promise<boolean> =>
      Date.now() < task.expiresAt && (await this.#end(taskId)) === undefined;

    return {
      taskId,
      signal: abort.signal,
      status: async (message) => {
        const write = async () => {
          if (!(await running())) return;
          await this.#set(task, ":status", { at: Date.now(), message });
        };
        // A failed write belongs to its caller and must not block later updates.
        const previous = this.#progressWrites.get(taskId);
        const current = previous ? previous.then(write, write) : write();
        this.#progressWrites.set(taskId, current);
        try {
          await current;
        } finally {
          if (this.#progressWrites.get(taskId) === current) {
            this.#progressWrites.delete(taskId);
          }
        }
      },
      requireInput: (requests) => this.#requireInput(task, requests),
      complete: async (result) => {
        await this.#settle(task, {
          status: "completed",
          at: Date.now(),
          result:
            task.tool === undefined ? result : this.#finish(task.tool, result),
        });
      },
      fail: async ({ code, message, data }) => {
        await this.#settle(task, {
          status: "failed",
          at: Date.now(),
          error: { code, message, ...(data !== undefined && { data }) },
        });
      },
    };
  }

  async #requireInput(
    task: TaskRecord,
    requests: InputRequests
  ): Promise<InputResponses> {
    const { taskId } = task;
    const keys = Object.keys(requests);
    if (keys.length === 0) return {};
    for (const [key, request] of Object.entries(requests)) {
      if (!canAnswer(request, task.clientCapabilities))
        throw new Error(
          `Task "${taskId}" cannot request input "${key}" (${request.method}): the client did not declare the capability for it`
        );
    }
    await this.#assertRunning(task);
    const inputs = await this.#inputs(taskId);
    const waiting = () =>
      new Error(`Task "${taskId}" is already waiting for input`);
    const previous = inputs.at(-1);
    if (previous !== undefined) {
      const answers = await this.#answers(taskId, previous.requests);
      if (answers.size < Object.keys(previous.requests).length) throw waiting();
    }
    const reused = keys.find((key) =>
      inputs.some((input) => Object.hasOwn(input.requests, key))
    );
    if (reused !== undefined)
      throw new Error(
        `Task "${taskId}" already used the input request key "${reused}"; keys are unique per task`
      );
    const record: InputRecord = { at: Date.now(), requests };
    if (!(await this.#add(task, `:input:${inputs.length}`, record))) {
      // Expired, or another call asked first.
      await this.#assertRunning(task);
      throw waiting();
    }

    for (;;) {
      const changed = this.#nextChange(taskId, INPUT_CHECK_MS);
      try {
        await this.#assertRunning(task);
        const answers = await this.#answers(taskId, requests);
        if (answers.size === keys.length)
          return Object.fromEntries(
            [...answers].map(([key, { response }]) => [key, response])
          );
        await changed.promise;
      } finally {
        changed.stop();
      }
    }
  }

  async #assertRunning({ taskId, expiresAt }: TaskRecord): Promise<void> {
    this.#closed.signal.throwIfAborted();
    if (Date.now() >= expiresAt) throw expired(taskId);
    const end = await this.#end(taskId);
    if (end?.status === "cancelled") throw cancelled(taskId);
    if (end !== undefined) throw new Error(`Task "${taskId}" has finished`);
  }

  /** Aborts `abort` when the task is cancelled, expires, or the server closes. */
  #watch(task: TaskRecord, abort: AbortController): void {
    const { taskId, expiresAt } = task;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = (reason?: unknown) => {
      clearTimeout(timer);
      this.#unlisten(taskId, check);
      if (reason !== undefined) abort.abort(reason);
    };
    const check = () => {
      clearTimeout(timer);
      if (this.#closed.signal.aborted) return stop(this.#closed.signal.reason);
      if (Date.now() >= expiresAt) return stop(expired(taskId));
      this.#end(taskId).then(
        (end) => {
          if (end === undefined) schedule();
          else stop(end.status === "cancelled" ? cancelled(taskId) : undefined);
        },
        // A storage outage says nothing about the task. Try again later.
        schedule
      );
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(
        check,
        Math.max(0, Math.min(CANCEL_CHECK_MS, expiresAt - Date.now()))
      );
      // Watching for cancellation must not keep a finished process alive.
      (timer as { unref?: () => void }).unref?.();
    };
    this.#listen(taskId, check);
    schedule();
  }

  /** Resolves when this process changes the task, or after `ms`. */
  #nextChange(taskId: string, ms: number) {
    let stop!: () => void;
    const promise = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.#listen(taskId, resolve);
      stop = () => {
        clearTimeout(timer);
        this.#unlisten(taskId, resolve);
      };
    });
    return { promise, stop };
  }

  #listen(taskId: string, listener: () => void): void {
    const listeners = this.#listeners.get(taskId) ?? new Set();
    this.#listeners.set(taskId, listeners.add(listener));
  }

  #unlisten(taskId: string, listener: () => void): void {
    const listeners = this.#listeners.get(taskId);
    listeners?.delete(listener);
    if (listeners?.size === 0) this.#listeners.delete(taskId);
  }

  #notify(taskId: string): void {
    for (const listener of [...(this.#listeners.get(taskId) ?? [])]) listener();
  }

  /** Records the final status, unless the task already has one. */
  async #settle(task: TaskRecord, end: EndRecord): Promise<void> {
    await this.#add(task, ":end", end);
    this.#notify(task.taskId);
  }

  #snapshot(task: TaskRecord, updatedAt: number) {
    return {
      taskId: task.taskId,
      createdAt: new Date(task.createdAt).toISOString(),
      lastUpdatedAt: new Date(updatedAt).toISOString(),
      ttlMs: task.ttlMs,
      ...(task.pollIntervalMs !== undefined && {
        pollIntervalMs: task.pollIntervalMs,
      }),
    };
  }

  async #task(taskId: string): Promise<TaskRecord | undefined> {
    const task = await this.#read<TaskRecord>(taskId);
    // Storage expires in whole seconds, so check the exact time as well.
    return task !== undefined && Date.now() < task.expiresAt ? task : undefined;
  }

  /** The task, unless it belongs to someone else. */
  async #owned(
    taskId: string,
    access: TaskAccess | undefined
  ): Promise<TaskRecord | undefined> {
    const task = await this.#task(taskId);
    return task?.principal === undefined || task.principal === access?.principal
      ? task
      : undefined;
  }

  #end(taskId: string): Promise<EndRecord | undefined> {
    return this.#read<EndRecord>(`${taskId}:end`);
  }

  /** Every set of input requests so far. Only the last can be unanswered. */
  async #inputs(taskId: string): Promise<InputRecord[]> {
    const inputs: InputRecord[] = [];
    for (;;) {
      const input = await this.#read<InputRecord>(
        `${taskId}:input:${inputs.length}`
      );
      if (input === undefined) return inputs;
      inputs.push(input);
    }
  }

  async #answers(
    taskId: string,
    requests: InputRequests
  ): Promise<Map<string, AnswerRecord>> {
    const answers = await Promise.all(
      Object.keys(requests).map(
        async (key) =>
          [
            key,
            await this.#read<AnswerRecord>(`${taskId}:answer:${key}`),
          ] as const
      )
    );
    return new Map(
      answers.filter(
        (entry): entry is [string, AnswerRecord] => entry[1] !== undefined
      )
    );
  }

  async #read<T>(key: string): Promise<T | undefined> {
    const value = await this.#storage.get(PREFIX + key);
    return value === undefined ? undefined : (JSON.parse(value) as T);
  }

  /** Writes a record that expires with its task. */
  async #set(task: TaskRecord, suffix: string, value: unknown): Promise<void> {
    const ttl = secondsLeft(task);
    if (ttl <= 0) return;
    await this.#storage.set(
      PREFIX + task.taskId + suffix,
      JSON.stringify(value),
      ttl
    );
  }

  /** Writes a record only if it is absent. Returns whether it did. */
  async #add(
    task: TaskRecord,
    suffix: string,
    value: unknown
  ): Promise<boolean> {
    const ttl = secondsLeft(task);
    if (ttl <= 0) return false;
    return this.#storage.add(
      PREFIX + task.taskId + suffix,
      JSON.stringify(value),
      ttl
    );
  }
}

/** Shared task state and the SDK extension that serves it. @internal */
export class TasksRuntime {
  /** Serves `tasks/get`, `tasks/update` and `tasks/cancel`. */
  readonly extension: TasksExtension;
  readonly #store: KeyValueTaskStore;

  /**
   * @param options - The server's `tasks` option.
   * @param finish - Applied to a tool's result when its task completes.
   */
  constructor(options: TasksOptions, finish: FinishResult) {
    if (options.store === undefined)
      console.info(
        "[mcp-use] Tasks store: in-memory (not shared across instances)"
      );
    this.#store = new KeyValueTaskStore(
      options.store ?? memoryStorage(),
      finish
    );
    this.extension = new TasksExtension(this.#store, {
      // The SDK default reads `extra.sub`, which mcp-use providers do not set.
      principal: (ctx) => principalOf(ctx.http?.authInfo),
      ...(options.defaultTtlMs !== undefined && {
        defaultTtlMs: options.defaultTtlMs,
      }),
      ...(options.defaultPollIntervalMs !== undefined && {
        defaultPollIntervalMs: options.defaultPollIntervalMs,
      }),
    });
  }

  /** Creates a task for the tool call that `ctx` belongs to. */
  async create(
    ctx: ServerContext,
    tool: string,
    options: CreateTaskOptions
  ): Promise<StartedTask> {
    const created = await this.extension.create(ctx, {
      ...options,
      context: { tool },
    });
    const { taskId } = created;
    const loaded = await this.#store.load(taskId);
    const store = this.#store;
    let handle: TaskHandle | undefined;
    return {
      taskId,
      get handle() {
        return (handle ??= store.handle(loaded));
      },
      // MCP middleware requires every tool result to have `content`.
      result: { ...created, content: [] } as TaskResult,
    };
  }

  /** Opens an existing task by ID. */
  async handle(taskId: string): Promise<TaskHandle> {
    return this.#store.handle(await this.#store.load(taskId));
  }

  /** Aborts the work of every open handle. */
  close(): void {
    this.#store.close();
  }
}

function secondsLeft({ expiresAt }: TaskRecord): number {
  return Math.ceil((expiresAt - Date.now()) / 1000);
}

function cancelled(taskId: string): Error {
  return new Error(`Task "${taskId}" was cancelled`);
}

function expired(taskId: string): Error {
  return new Error(`Task "${taskId}" expired`);
}
