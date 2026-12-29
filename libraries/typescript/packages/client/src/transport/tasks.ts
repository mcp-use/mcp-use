import {
  DEFAULT_REQUEST_TIMEOUT_MSEC,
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
  CreateTaskResult,
  DetailedTask,
  InputResponse,
  TaskInputRequest,
  TasksClientExtension,
} from "@modelcontextprotocol/client/ext/tasks";
import { logger } from "../utils/logging.js";

/** Longest delay `setTimeout` accepts. */
const MAX_TIMER_MS = 2_147_483_647;
const DEFAULT_POLL_INTERVAL_MS = 1_000;
/** Longest wait for a cancel, including any sign-in it needs. */
const CANCEL_TIMEOUT_MS = 5_000;

/** Request options for a tool call. */
export interface CallToolOptions extends RequestOptions {
  /**
   * Called with every update when the tool answers with an MCP Task, including
   * the final one. The client waits for returned promises. Throwing or
   * rejecting requests cancellation of an active task. Direct results skip this callback.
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

/**
 * The timeout for one request of a call that started at `startedAt`: `timeout`,
 * or what is left of `maxTotalTimeout` when that is less.
 *
 * @internal
 */
export function requestTimeout(
  options: RequestOptions | undefined,
  startedAt: number
): number | undefined {
  const { timeout, maxTotalTimeout } = options ?? {};
  if (maxTotalTimeout === undefined) return timeout;
  const remaining = startedAt + maxTotalTimeout - Date.now();
  return Math.max(
    1,
    Math.min(timeout ?? DEFAULT_REQUEST_TIMEOUT_MSEC, remaining)
  );
}

interface FollowTaskParams {
  tasks: TasksClientExtension;
  initialTask: CreateTaskResult;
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
 * Requests cancellation when the caller aborts, `maxTotalTimeout` passes, or an
 * input request cannot be answered. A failed poll leaves the task running.
 *
 * @internal
 */
export async function followTask({
  tasks,
  initialTask,
  options,
  startedAt,
  execute,
  answer,
}: FollowTaskParams): Promise<CallToolResult> {
  const { taskId } = initialTask;
  const { signal, maxTotalTimeout, onTask } = options ?? {};
  const asked = new Set<string>();
  const inputAbort = new AbortController();
  const pollSignal = signal
    ? AbortSignal.any([signal, inputAbort.signal])
    : inputAbort.signal;
  let updateFailure: { error: unknown } | undefined;
  let terminal = false;
  let cancellation: Promise<void> | undefined;
  let wake: (() => void) | undefined;

  const requestOptions = () => ({
    signal: pollSignal,
    timeout: requestTimeout(options, startedAt),
  });
  const timeLeft = () => startedAt + (maxTotalTimeout ?? Infinity) - Date.now();

  const answerRequest = async (key: string, request: TaskInputRequest) => {
    let response: InputResponse;
    try {
      response = await answer(request);
    } catch (error) {
      // The poll may have failed while the user was answering. Cancellation
      // cannot depend on the loop getting another successful response.
      if (!terminal) {
        inputAbort.abort(error);
        void cancelTask();
      }
      wake?.();
      return;
    }
    try {
      await execute(async () => {
        // Authorization can delay or retry the update after cancellation.
        if (terminal || pollSignal.aborted || timeLeft() <= 0) return;
        await tasks.update(taskId, { [key]: response }, requestOptions());
      });
    } catch (error) {
      // An update can race a completed task. Prefer its final outcome.
      updateFailure ??= { error };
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

  const cancelTask = () => {
    // Stop pending input updates even when cancellation itself fails.
    inputAbort.abort();
    return (cancellation ??= sendCancel());
  };
  const sendCancel = async () => {
    const sent = execute(() =>
      tasks.cancel(taskId, { timeout: CANCEL_TIMEOUT_MS })
    ).catch((error) => {
      logger.debug(`Failed to cancel task '${taskId}':`, error);
    });
    // `execute` may wait for the user to sign in. The caller should not.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waited = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, CANCEL_TIMEOUT_MS);
    });
    await Promise.race([sent, waited]);
    clearTimeout(timer);
  };

  const cancelOnTimeout = async () => {
    // Awaited, so the cancel is sent even if the caller disconnects next.
    await cancelTask();
    return new SdkError(
      SdkErrorCode.RequestTimeout,
      "Maximum total timeout exceeded",
      { maxTotalTimeout, totalElapsed: Date.now() - startedAt }
    );
  };

  const report = async (task: DetailedTask) => {
    try {
      if (onTask) {
        await waitForProgress(
          Promise.resolve(onTask(task)),
          pollSignal,
          timeLeft
        );
      }
    } catch (error) {
      if (!terminal) await cancelTask();
      throw error;
    }
  };

  // A working handle is already a complete progress snapshot. Publish its
  // ID before the first poll, which may need sign-in or fail altogether.
  if (initialTask.status === "working" && !signal?.aborted && timeLeft() > 0) {
    await report({ ...initialTask, status: "working" });
  }

  for (;;) {
    if (inputAbort.signal.aborted) {
      await cancelTask();
      throw inputAbort.signal.reason;
    }
    if (signal?.aborted) {
      void cancelTask();
      throw signal.reason;
    }

    if (timeLeft() <= 0) throw await cancelOnTimeout();
    let task: DetailedTask;
    try {
      task = await execute(() => tasks.get(taskId, requestOptions()));
    } catch (error) {
      if (inputAbort.signal.aborted) {
        await cancelTask();
        throw inputAbort.signal.reason;
      }
      if (signal?.aborted) void cancelTask();
      // The poll was cut short by the total limit. Timers can fire 1 ms early.
      else if (timeLeft() <= 1) throw await cancelOnTimeout();
      throw error;
    }
    if (timeLeft() <= 0) throw await cancelOnTimeout();
    terminal = task.status !== "working" && task.status !== "input_required";
    await report(task);
    if (timeLeft() <= 0) throw await cancelOnTimeout();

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

    if (updateFailure) {
      await cancelTask();
      throw updateFailure.error;
    }

    const remaining = timeLeft();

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

/** Keep cancellation and the overall deadline active during an async observer. */
async function waitForProgress(
  progress: Promise<unknown>,
  signal: AbortSignal,
  timeLeft: () => number
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    const schedule = () => {
      const remaining = timeLeft();
      if (!Number.isFinite(remaining)) return;
      if (remaining > MAX_TIMER_MS) {
        timer = setTimeout(schedule, MAX_TIMER_MS);
        return;
      }
      timer = setTimeout(
        () =>
          reject(
            new SdkError(
              SdkErrorCode.RequestTimeout,
              "Maximum total timeout exceeded"
            )
          ),
        Math.max(0, remaining)
      );
    };
    schedule();
  });
  try {
    await Promise.race([progress, stopped]);
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener("abort", abort);
  }
}
