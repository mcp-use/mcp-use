import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type {
  DetailedTask,
  ElicitResult,
  McpServer,
} from "@mcp-use/client/react";
import type { PendingElicitationRequest } from "@/client/types/pending-requests";
import {
  getStoredConnectionConfig,
  type EditableConnectionConfig,
} from "@/client/utils/connectionUpdates";
import { localKey } from "@/client/utils/localKey";

export type TaskServer = Pick<
  McpServer,
  "id" | "url" | "callTool" | "extensions" | "state" | "tools"
>;

export interface TaskInput extends PendingElicitationRequest {
  answer: (result: ElicitResult) => void;
}

export interface Run {
  id: string;
  serverId: string;
  name: string;
  args: Record<string, unknown>;
  start: number;
  end?: number;
  outcome?: "cancelled" | "failed" | "completed" | "direct";
  task?: DetailedTask;
  inputs: TaskInput[];
  events: { time: number; message: string }[];
  result?: unknown;
  error?: string;
  controller: AbortController;
}

type CallOptions = NonNullable<Parameters<McpServer["callTool"]>[2]>;

interface TaskRuns {
  runs: Run[];
  selectedId: string | undefined;
  select: (id: string | undefined) => void;
  open: (taskId: string) => void;
  execute: (
    name: string,
    args: Run["args"],
    source: "tools" | "tasks",
    options?: CallOptions
  ) => Promise<unknown>;
}

const MAX_FINISHED_PER_SERVER = 100;
const MAX_EVENTS_PER_RUN = 200;

// History is newest first. Never evict an active run or its pending questions.
function trimHistory(history: Run[], serverId: string) {
  let finished = 0;
  return history.filter((run) => {
    if (run.serverId !== serverId || run.end === undefined) return true;
    return ++finished <= MAX_FINISHED_PER_SERVER;
  });
}

const Context = createContext<TaskRuns | null>(null);
export const useTaskRuns = () => useContext(Context);

export function supportsTasks(server?: TaskServer) {
  return server?.extensions?.["io.modelcontextprotocol/tasks"] !== undefined;
}

function taskLabel(task: DetailedTask) {
  return {
    working: "Working",
    input_required: "Waiting for input",
    completed: "Completed",
    cancelled: "Cancelled",
    failed: "Failed",
  }[task.status];
}

// Keep each invocation independent of the selected tool, tab and server.
// A direct response belongs here only when launched from Tasks.
export function TaskRunsProvider({
  server,
  connections,
  enabled,
  navigate,
  children,
}: {
  server?: TaskServer;
  connections: TaskServer[];
  enabled: boolean;
  navigate: () => void;
  children: ReactNode;
}) {
  const [history, setHistory] = useState<Run[]>([]);
  const [selected, setSelected] = useState<Record<string, string | undefined>>(
    {}
  );
  useEffect(() => {
    const connected = new Set(connections.map((c) => c.id));
    setHistory((prev) =>
      prev.some((r) => !connected.has(r.serverId))
        ? prev.filter((r) => connected.has(r.serverId))
        : prev
    );
  }, [connections]);

  if (!server || !enabled || !supportsTasks(server))
    return <Context.Provider value={null}>{children}</Context.Provider>;
  const serverId = server.id;
  const runs = history.filter((r) => r.serverId === serverId);
  const select = (id: string | undefined) =>
    setSelected((prev) => ({ ...prev, [serverId]: id }));

  const execute: TaskRuns["execute"] = async (name, args, source, options) => {
    const controller = new AbortController();
    const signal = options?.signal
      ? AbortSignal.any([controller.signal, options.signal])
      : controller.signal;
    const start = Date.now();
    const id = localKey();
    let run: Run = {
      id,
      serverId,
      name,
      args,
      start,
      controller,
      inputs: [],
      events: [{ time: start, message: "Tool called" }],
    };
    let tracked = false;
    const publish = (changes: Partial<Run>, message?: string) => {
      if (message && message !== run.events.at(-1)?.message) {
        changes.events = [...run.events, { time: Date.now(), message }].slice(
          -MAX_EVENTS_PER_RUN
        );
      }
      run = { ...run, ...changes };
      const snapshot = run;
      if (!tracked) {
        tracked = true;
        setHistory((prev) => [snapshot, ...prev]);
      } else {
        setHistory((prev) => {
          const updated = prev.map((r) => (r.id === id ? snapshot : r));
          return snapshot.end === undefined
            ? updated
            : trimHistory(updated, serverId);
        });
      }
    };
    if (source === "tasks") {
      publish({});
      select(id);
    }
    const pending = new Set<() => void>();
    const settings =
      getStoredConnectionConfig<EditableConnectionConfig>(serverId);
    try {
      const result: unknown = await server.callTool(name, args, {
        timeout: settings?.requestTimeout ?? 600000,
        maxTotalTimeout: settings?.maxTotalTimeout,
        resetTimeoutOnProgress: settings?.resetTimeoutOnProgress ?? true,
        ...options,
        signal,
        onTask(task) {
          options?.onTask?.(task);
          const message =
            task.status === "working"
              ? task.statusMessage || "Working"
              : taskLabel(task);
          if (
            run.task?.status !== task.status ||
            run.task.statusMessage !== task.statusMessage ||
            run.task.lastUpdatedAt !== task.lastUpdatedAt
          ) {
            if (!tracked) select(id);
            publish({ task }, message);
          }
        },
        onTaskElicitation(request) {
          return new Promise<ElicitResult>((resolve, reject) => {
            const dismiss = () => reject(new Error("Task ended"));
            pending.add(dismiss);
            const input: TaskInput = {
              request,
              id: localKey(),
              timestamp: Date.now(),
              serverName: server.url ?? serverId,
              answer(result) {
                if (!pending.delete(dismiss)) return;
                publish(
                  { inputs: run.inputs.filter((i) => i !== input) },
                  {
                    accept: "Input accepted",
                    decline: "Input declined",
                    cancel: "Input cancelled",
                  }[result.action]
                );
                resolve(result);
              },
            };
            publish({ inputs: [...run.inputs, input] });
          });
        },
      });
      if (tracked) {
        const failed =
          (result as { isError?: boolean } | null)?.isError === true;
        publish(
          {
            result,
            end: Date.now(),
            inputs: [],
            outcome: failed ? "failed" : run.task ? "completed" : "direct",
          },
          failed
            ? "Tool returned an error"
            : run.task
              ? "Completed"
              : "Direct response"
        );
      }
      return result;
    } catch (error) {
      if (tracked) {
        const cancelled = signal.aborted || run.task?.status === "cancelled";
        publish(
          {
            end: Date.now(),
            inputs: [],
            outcome: cancelled ? "cancelled" : "failed",
            error: cancelled
              ? undefined
              : error instanceof Error
                ? error.message
                : String(error),
          },
          cancelled ? "Cancelled" : "Failed"
        );
      }
      throw error;
    } finally {
      for (const dismiss of pending) dismiss();
      pending.clear();
    }
  };

  return (
    <Context.Provider
      value={{
        runs,
        selectedId: selected[serverId],
        select,
        execute,
        open(taskId) {
          select(runs.find((r) => r.task?.taskId === taskId)?.id);
          navigate();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
