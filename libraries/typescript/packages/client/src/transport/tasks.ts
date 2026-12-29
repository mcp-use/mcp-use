import {
  ProtocolError,
  SdkError,
  SdkErrorCode,
  type CallToolResult,
  type ElicitRequestFormParams,
  type ElicitRequestURLParams,
  type ElicitResult,
  type RequestOptions,
} from "@modelcontextprotocol/client";
import type {
  DetailedTask,
  InputResponse,
  TaskInputRequest,
  TasksClientExtension,
} from "@modelcontextprotocol/client/ext/tasks";
import { logger } from "../utils/logging.js";

/** Longest delay `setTimeout` accepts. */
const MAX_TIMER_MS = 2_147_483_647;
const DEFAULT_POLL_INTERVAL_MS = 1_000;
/** Longest wait for the server to acknowledge a cancel. */
const CANCEL_TIMEOUT_MS = 5_000;

/** Request options for a tool call. */
export interface CallToolOptions extends RequestOptions {
  /**
   * Called with every update when the tool answers with an MCP Task, including
   * the final one. Not called for tools that answer directly.
   *
   * @experimental
   */
  onTask?: (task: DetailedTask) => void;
  /**
   * Answer elicitation requests for this call's task in place of the connection
   * handler. The connection must still advertise elicitation support.
   *
   * @experimental
   */
  onTaskElicitation?: (
    params: ElicitRequestFormParams | ElicitRequestURLParams
  ) => Promise<ElicitResult>;
}

interface FollowTaskParams {
  tasks: TasksClientExtension;
  taskId: string;
  options: CallToolOptions | undefined;
  /** When the tool call started; `maxTotalTimeout` counts from here. */
  startedAt: number;
  /** Runs one request with the connector's authorization handling. */
  execute: <T>(operation: () => Promise<T>) => Promise<T>;
  /** Answers one input request from the server. */
  answer: (request: TaskInputRequest) => Promise<InputResponse>;
}

/**
 * Polls a task until it finishes, answering input requests along the way.
 *
 * Cancels the task when the caller aborts, `maxTotalTimeout` passes, or an
 * input request cannot be answered. A failed poll leaves the task running.
 *
 * @internal
 */
export async function followTask({
  tasks,
  taskId,
  options,
  startedAt,
  execute,
  answer,
}: FollowTaskParams): Promise<CallToolResult> {
  const { signal, timeout, maxTotalTimeout, onTask } = options ?? {};
  const asked = new Set<string>();
  let inputFailure: { error: unknown } | undefined;
  let wake: (() => void) | undefined;

  const answerRequest = async (key: string, request: TaskInputRequest) => {
    try {
      const response = await answer(request);
      await execute(() =>
        tasks.update(taskId, { [key]: response }, { signal, timeout })
      );
    } catch (error) {
      inputFailure ??= { error };
    }
    wake?.();
  };

  /** Waits for the next poll, or less if an answer or an abort comes first. */
  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      if (signal?.aborted) return resolve();
      const done = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      signal?.addEventListener("abort", done, { once: true });
      wake = done;
    });

  const cancelTask = () =>
    tasks.cancel(taskId, { timeout: CANCEL_TIMEOUT_MS }).catch((error) => {
      logger.debug(`Failed to cancel task '${taskId}':`, error);
    });

  for (;;) {
    if (signal?.aborted) {
      void cancelTask();
      throw signal.reason;
    }

    let task: DetailedTask;
    try {
      task = await execute(() => tasks.get(taskId, { signal, timeout }));
    } catch (error) {
      if (signal?.aborted) void cancelTask();
      throw error;
    }
    onTask?.(task);

    if (task.status === "completed") return task.result as CallToolResult;
    if (task.status === "failed") {
      throw new ProtocolError(
        task.error.code,
        task.error.message,
        task.error.data
      );
    }
    if (task.status === "cancelled") {
      throw new Error(task.statusMessage ?? `Task '${taskId}' was cancelled`);
    }

    // Checked after the poll: an answer also fails when the task has just
    // finished, and the task's own outcome is the better one to report.
    if (inputFailure) {
      await cancelTask();
      throw inputFailure.error;
    }

    const totalElapsed = Date.now() - startedAt;
    const remaining = (maxTotalTimeout ?? Infinity) - totalElapsed;
    if (remaining <= 0) {
      // Awaited, so the cancel is sent even if the caller disconnects next.
      await cancelTask();
      throw new SdkError(
        SdkErrorCode.RequestTimeout,
        "Maximum total timeout exceeded",
        { maxTotalTimeout, totalElapsed }
      );
    }

    if (task.status === "input_required") {
      for (const [key, request] of Object.entries(task.inputRequests)) {
        if (asked.has(key)) continue;
        asked.add(key);
        // Not awaited, so a cancelled or expired task is still noticed while
        // the user is deciding.
        void answerRequest(key, request);
      }
    }

    const delay = task.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    await pause(Math.min(delay, remaining, MAX_TIMER_MS));
  }
}
