// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { McpServer } from "@mcp-use/client/react";
import { TaskRunsProvider, useTaskRuns, type TaskServer } from "../TaskRuns";
import { TasksTab } from "../TasksTab";

const container = document.createElement("div");
let root: ReturnType<typeof createRoot>;

async function render(callTool: McpServer["callTool"]) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const server: TaskServer = {
    id: "reports",
    state: "ready",
    extensions: { "io.modelcontextprotocol/tasks": {} },
    tools: [
      { name: "report", inputSchema: { type: "object" } },
      { name: "months", inputSchema: { type: "object" } },
    ],
    callTool,
  };
  root = createRoot(container);
  await act(async () =>
    root.render(
      <TaskRunsProvider
        server={server}
        connections={[server]}
        enabled
        navigate={() => {}}
      >
        <TasksTab server={server} />
      </TaskRunsProvider>
    )
  );
}

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

async function click(name: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (b) => !b.closest("[hidden]") && b.textContent?.trim().startsWith(name)
  );
  if (!button) throw new Error("Missing button " + name);
  await act(async () => button.click());
}

it("keeps an inline answer with its task while a direct tool runs and allows a rerun", async () => {
  await render(async (name, _args, options) => {
    if (name === "months")
      return { content: [{ type: "text", text: "June and July" }] };
    const task = {
      taskId: "june",
      createdAt: "2026-01-01T00:00:00Z",
      lastUpdatedAt: "2026-01-01T00:00:00Z",
      ttlMs: 60000,
      status: "working" as const,
      statusMessage: "Computing totals",
    };
    options?.onTask?.(task);
    options?.onTask?.(task);
    const answer = await options?.onTaskElicitation?.({
      mode: "form",
      message: "Include channels?",
      requestedSchema: {
        type: "object",
        properties: { detail: { type: "boolean" } },
      },
    });
    return {
      content: [
        {
          type: "text",
          text:
            answer?.action === "accept" && answer.content?.detail
              ? "By channel"
              : "Summary only",
        },
      ],
    };
  });
  await click("report");
  await click("Run tool");
  expect(
    container.querySelector("ol")?.textContent?.match(/Computing totals/g)
  ).toHaveLength(1);
  const checkbox = container.querySelector<HTMLElement>(
    '[data-testid="task-input-detail"]'
  )!;
  await act(async () => checkbox.click());
  await click("New run");
  await click("months");
  await click("Run tool");
  expect(container.textContent).toContain("June and July");
  await click("report");
  await click("Accept");
  expect(container.textContent).toContain("By channel");
  await click("Rerun");
  await click("Run tool");
  await click("Decline");
  expect(container.textContent).toContain("Summary only");
});

it("aborts the selected run and removes its input prompt", async () => {
  await render(async (_name, _args, options) => {
    const signal = options!.signal!;
    const stopped = new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason))
    );
    const answer = options!.onTaskElicitation!({
      mode: "form",
      message: "Confirm run?",
      requestedSchema: { type: "object", properties: {} },
    });
    return Promise.race([answer, stopped]);
  });
  await click("report");
  await click("Run tool");
  expect(container.textContent).toContain("Confirm run?");
  await click("Cancel run");
  expect(container.textContent).toContain("Cancelled");
  expect(container.textContent).not.toContain("Confirm run?");
});

it("runs without a secure context and shows a link it cannot open", async () => {
  // Browsers leave out `randomUUID` on plain HTTP pages.
  vi.stubGlobal("crypto", {});
  await render(async (_name, _args, options) => {
    const answer = await options!.onTaskElicitation!({
      mode: "url",
      message: "Approve in the app",
      elicitationId: "approve-1",
      url: "bankapp://approve/1",
    });
    return { content: [{ type: "text", text: `Answer: ${answer.action}` }] };
  });
  await click("report");
  await click("Run tool");
  expect(container.textContent).toContain("bankapp://approve/1");
  expect(container.querySelector("a")).toBeNull();
  await click("Decline");
  expect(container.textContent).toContain("Answer: decline");
});

it("limits finished history and activity without evicting active runs", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const server: TaskServer = {
    id: "reports",
    state: "ready",
    tools: [],
    extensions: { "io.modelcontextprotocol/tasks": {} },
    async callTool(name, _args, options) {
      if (name === "active") {
        for (let i = 0; i < 201; i++) {
          options?.onTask?.({
            taskId: "live",
            status: "working",
            statusMessage: "Step " + i,
            createdAt: new Date(0).toISOString(),
            lastUpdatedAt: new Date(i).toISOString(),
            ttlMs: 60000,
          });
        }
        await new Promise<void>((resolve) =>
          options?.signal?.addEventListener("abort", () => resolve())
        );
      }
      return { content: [] };
    },
  };
  let tasks!: NonNullable<ReturnType<typeof useTaskRuns>>;
  function Probe() {
    tasks = useTaskRuns()!;
    return null;
  }
  root = createRoot(container);
  await act(async () =>
    root.render(
      <TaskRunsProvider
        server={server}
        connections={[server]}
        enabled
        navigate={() => {}}
      >
        <Probe />
      </TaskRunsProvider>
    )
  );
  let active!: Promise<unknown>;
  await act(async () => {
    active = tasks.execute("active", {}, "tools");
    for (let i = 0; i < 101; i++) await tasks.execute("run-" + i, {}, "tasks");
  });
  expect(tasks.runs).toHaveLength(101);
  expect(tasks.runs.some((run) => run.name === "run-0")).toBe(false);
  const live = tasks.runs.find((run) => run.name === "active")!;
  expect(live.events).toHaveLength(200);
  expect(live.events.at(-1)?.message).toBe("Step 200");
  await act(async () => {
    live.controller.abort();
    await active;
  });
  expect(tasks.runs).toHaveLength(100);
});
