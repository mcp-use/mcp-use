import { TasksClientExtension } from "@modelcontextprotocol/client/ext/tasks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { followTask } from "../../../src/transport/tasks.js";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function taskParams() {
  const tasks = new TasksClientExtension();
  vi.spyOn(tasks, "cancel").mockResolvedValue(undefined);
  const now = new Date().toISOString();
  return {
    tasks,
    initialTask: {
      resultType: "task" as const,
      taskId: "test",
      status: "working" as const,
      createdAt: now,
      lastUpdatedAt: now,
      ttlMs: null,
    },
    startedAt: Date.now(),
    execute: <T>(operation: () => Promise<T>) => operation(),
    answer: async () => ({ roots: [] }),
  };
}

it("discards input answered after the total deadline cancels a task", async () => {
  const params = taskParams();
  const { tasks, initialTask } = params;
  vi.spyOn(tasks, "get").mockResolvedValue({
    ...initialTask,
    status: "input_required",
    inputRequests: { list: { method: "roots/list" } },
  });
  const update = vi.spyOn(tasks, "update").mockResolvedValue(undefined);
  let respond!: () => void;
  const result = followTask({
    ...params,
    options: { maxTotalTimeout: 100 },
    answer: () =>
      new Promise((resolve) => {
        respond = () => resolve({ roots: [] });
      }),
  });
  const rejected = expect(result).rejects.toThrow(
    "Maximum total timeout exceeded"
  );
  await vi.advanceTimersByTimeAsync(100);
  await rejected;
  expect(tasks.cancel).toHaveBeenCalledOnce();
  respond();
  await vi.advanceTimersByTimeAsync(0);
  expect(update).not.toHaveBeenCalled();
});

it("keeps a long deadline active while progress is pending", async () => {
  const params = taskParams();
  const maxTimer = 2_147_483_647;
  const result = followTask({
    ...params,
    options: {
      maxTotalTimeout: maxTimer + 25,
      onTask: () => new Promise(() => {}),
    },
  });
  const rejected = expect(result).rejects.toThrow(
    "Maximum total timeout exceeded"
  );
  await vi.advanceTimersByTimeAsync(maxTimer + 24);
  expect(params.tasks.cancel).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(params.tasks.cancel).toHaveBeenCalledOnce();
  await rejected;
  expect(vi.getTimerCount()).toBe(0);
});

it("aborts an in-flight update when progress reporting fails", async () => {
  const params = taskParams();
  const { tasks, initialTask } = params;
  vi.spyOn(tasks, "get").mockResolvedValue({
    ...initialTask,
    status: "input_required",
    inputRequests: { list: { method: "roots/list" } },
    pollIntervalMs: 10,
  });
  let signal: AbortSignal | undefined;
  vi.spyOn(tasks, "update").mockImplementation(
    async (_id, _answers, options) => {
      signal = options?.signal;
      await new Promise<void>((resolve) =>
        signal?.addEventListener("abort", () => resolve())
      );
    }
  );
  const result = followTask({
    ...params,
    options: {
      onTask: () => {
        if (signal) throw new Error("Observer stopped");
      },
    },
  });
  const rejected = expect(result).rejects.toThrow("Observer stopped");
  await vi.advanceTimersByTimeAsync(10);
  await rejected;
  expect(tasks.cancel).toHaveBeenCalledOnce();
  expect(signal?.aborted).toBe(true);
});
