import type { Tool } from "@mcp-use/client/react";
import { useEffect, useId, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  CircleSlash,
  Clock3,
  ListChecks,
  LoaderCircle,
  MessageSquareText,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  Wrench,
} from "lucide-react";
import { cn } from "@/client/lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ToolInputForm } from "../tools/ToolInputForm";
import { useToolArguments } from "../tools/useToolArguments";
import { JSONDisplay } from "../shared/JSONDisplay";
import { useTaskRuns, type TaskServer, type Run } from "./TaskRuns";
import { TaskQuestion } from "./TaskQuestion";

function elapsed(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return seconds < 60
    ? seconds + "s"
    : Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
}

function Duration({ run }: { run: Run }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (run.end) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [run.end]);
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {elapsed((run.end ?? now) - run.start)}
    </span>
  );
}

function Status({ run }: { run: Run }) {
  const status = run.outcome ?? (run.inputs.length ? "input" : "working");
  const { Icon, color, label } = {
    failed: {
      Icon: CircleAlert,
      color: "text-red-600 dark:text-red-400",
      label: "Failed",
    },
    working: {
      Icon: LoaderCircle,
      color: "text-blue-600 dark:text-blue-400",
      label: "Working",
    },
    input: {
      Icon: MessageSquareText,
      color: "text-amber-700 dark:text-amber-400",
      label: "Waiting for input",
    },
    cancelled: {
      Icon: CircleSlash,
      color: "text-muted-foreground",
      label: "Cancelled",
    },
    direct: {
      Icon: CheckCircle2,
      color: "text-emerald-700 dark:text-emerald-400",
      label: "Direct response",
    },
    completed: {
      Icon: CheckCircle2,
      color: "text-emerald-700 dark:text-emerald-400",
      label: "Completed",
    },
  }[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        color
      )}
    >
      <Icon
        className={cn("size-3.5", status === "working" && "animate-spin")}
      />
      {label}
    </span>
  );
}

interface Draft {
  name: string;
  args?: Run["args"];
}

export function TasksTab({ server }: { server: TaskServer }) {
  const tasks = useTaskRuns()!;
  const { runs, selectedId, select } = tasks;
  const [draft, setDraft] = useState<Draft>();
  const [search, setSearch] = useState("");
  const selected = runs.find((r) => r.id === selectedId);
  const tool = server.tools.find((t) => t.name === draft?.name);
  function choose(value?: Draft) {
    setDraft(value);
    setSearch("");
    select(undefined);
  }
  const matches = server.tools.filter((t) =>
    (t.name + " " + (t.description ?? ""))
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );
  return (
    <div className="flex h-full min-w-0 flex-col md:flex-row">
      <aside className="flex min-h-0 max-h-[32%] flex-col border-b border-border md:max-h-full md:w-[30%] md:min-w-60 md:max-w-sm md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ListChecks className="size-4" />
            Tasks{" "}
            <span className="rounded-full bg-accent px-2 text-xs font-normal text-muted-foreground">
              {runs.length}
            </span>
          </h2>
          <Button size="sm" variant="outline" onClick={() => choose()}>
            <Plus /> New run
          </Button>
        </div>
        <div className="overflow-y-auto">
          {runs.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-5 py-8 text-center text-sm text-muted-foreground">
              <CircleDashed className="size-5" />
              No runs yet
            </div>
          )}
          {runs.map((run) => (
            <button
              key={run.id}
              type="button"
              aria-current={run === selected}
              onClick={() => select(run.id)}
              className="flex w-full cursor-pointer flex-col gap-2 border-b border-border px-4 py-3 text-left hover:bg-accent/60 aria-current:bg-accent"
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="truncate font-mono text-sm font-medium">
                  {run.name}
                </span>
                <Duration run={run} />
              </span>
              <span className="flex w-full flex-wrap items-center justify-between gap-1">
                <Status run={run} />
                <span className="text-xs text-muted-foreground">
                  {new Date(run.start).toLocaleTimeString()}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      {/* Keep open forms mounted so switching runs preserves unsent input. */}
      {runs
        .filter((run) => run === selected || run.inputs.length > 0)
        .map((run) => (
          <div
            key={run.id}
            className="min-w-0 flex-1 overflow-y-auto"
            hidden={run !== selected}
          >
            <RunDetails
              run={run}
              onRerun={
                server.tools.some((t) => t.name === run.name)
                  ? () => choose({ name: run.name, args: run.args })
                  : undefined
              }
            />
          </div>
        ))}
      {!selected && (
        <div className="min-w-0 flex-1 overflow-y-auto">
          {tool ? (
            <RunForm
              tool={tool}
              initial={draft?.args}
              ready={server.state === "ready"}
              back={() => choose()}
            />
          ) : (
            <div className="mx-auto max-w-3xl p-5 sm:p-7">
              <h3 className="text-base font-semibold">Run a tool</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose any tool. The server can start a task or return a result
                immediately.
              </p>
              <div className="relative my-5">
                <Search className="absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search tools"
                  aria-label="Search tools"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="divide-y divide-border">
                {matches.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-3 py-4 text-left hover:bg-accent/50"
                    onClick={() => choose({ name: t.name })}
                  >
                    <Wrench className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-sm font-medium">
                        {t.name}
                      </span>
                      <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                        {t.description}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
                {!matches.length && (
                  <p className="text-sm text-muted-foreground">
                    {search ? "No matching tools" : "No tools available"}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RunForm({
  tool,
  initial,
  ready,
  back,
}: {
  tool: Tool;
  initial?: Run["args"];
  ready: boolean;
  back: () => void;
}) {
  const tasks = useTaskRuns()!;
  // The Tools form can be mounted too, with fields of any name.
  const idPrefix = useId();
  const {
    toolArgs,
    handleArgChange,
    setFields,
    sendEmptyFields,
    handleToggleEmpty,
    payloadToSend,
  } = useToolArguments(tool, initial);
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-5 sm:p-7">
      <Button variant="ghost" size="sm" onClick={back}>
        <ArrowLeft />
        All tools
      </Button>
      <div>
        <h3 className="break-all font-mono font-semibold">{tool.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
      </div>
      <ToolInputForm
        selectedTool={tool}
        toolArgs={toolArgs}
        onArgChange={handleArgChange}
        setFields={setFields}
        sendEmptyFields={sendEmptyFields}
        onToggleEmpty={handleToggleEmpty}
        idPrefix={idPrefix}
      />
      <Button
        disabled={!ready}
        onClick={() => {
          void tasks.execute(tool.name, payloadToSend, "tasks").catch(() => {
            /* RunDetails shows the failure */
          });
        }}
      >
        <Play />
        Run tool
      </Button>
    </div>
  );
}

function RunDetails({ run, onRerun }: { run: Run; onRerun?: () => void }) {
  const [raw, setRaw] = useState(false);
  const content = (
    run.result as { content?: { type: string; text?: string }[] } | undefined
  )?.content;
  const text =
    Array.isArray(content) &&
    content.length &&
    content.every((c) => c.type === "text")
      ? content.map((c) => c.text).join("\n")
      : null;
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-5 sm:p-7">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="min-w-0 break-all font-mono font-semibold">
            {run.name}
          </h3>
          {run.end ? (
            onRerun && (
              <Button variant="outline" size="sm" onClick={onRerun}>
                <RotateCcw />
                Rerun
              </Button>
            )
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => run.controller.abort()}
            >
              <Square />
              Cancel run
            </Button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Status run={run} />
          <span className="inline-flex items-center gap-1">
            <Clock3 className="size-3" />
            <Duration run={run} />
          </span>
          {run.task && (
            <span className="break-all font-mono" title="Task ID">
              {run.task.taskId}
            </span>
          )}
        </div>
      </div>
      {run.inputs.map((input) => (
        <TaskQuestion key={input.id} input={input} />
      ))}
      {run.error !== undefined && (
        <p role="alert" className="break-words text-sm text-destructive">
          {run.error}
        </p>
      )}
      {run.result !== undefined && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-medium">Result</h4>
            {text && (
              <Button size="sm" variant="ghost" onClick={() => setRaw(!raw)}>
                {raw ? "Formatted" : "Raw JSON"}
              </Button>
            )}
          </div>
          <div className="rounded-xl bg-muted p-4">
            {text && !raw ? (
              <pre className="text-sm break-words whitespace-pre-wrap">
                {text}
              </pre>
            ) : (
              <JSONDisplay data={run.result} />
            )}
          </div>
        </section>
      )}
      <section>
        <h4 className="mb-3 text-sm font-medium">Activity</h4>
        <ol aria-live="polite">
          {run.events.map(({ message, time }, i) => (
            <li
              key={i}
              className="relative flex items-start gap-3 pb-3 text-sm last:pb-0"
            >
              <span
                className="absolute top-2 bottom-0 left-[4px] w-px bg-border last:hidden"
                hidden={i === run.events.length - 1}
              />
              <span
                className={cn(
                  "z-10 mt-1.5 size-[9px] shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-600",
                  i === run.events.length - 1 &&
                    "bg-foreground dark:bg-foreground"
                )}
              />
              <span className="w-12 shrink-0 text-muted-foreground tabular-nums">
                {elapsed(time - run.start)}
              </span>
              <span className="min-w-0 break-words">{message}</span>
            </li>
          ))}
        </ol>
      </section>
      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-sm font-medium">
          Arguments
        </summary>
        <JSONDisplay className="mt-3" data={run.args} />
      </details>
      {run.task && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Last task snapshot
          </summary>
          <JSONDisplay className="mt-3" data={run.task} />
        </details>
      )}
    </div>
  );
}
