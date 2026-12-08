import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Tool } from "@modelcontextprotocol/client";
import type { MCPClient } from "../../../src/core/node.js";

/**
 * The kosa8 SDK is an optional dependency, so its E2B-compatible Sandbox class
 * is mocked here. The mock records every call and lets each test decide what a
 * sandbox run prints.
 */
vi.mock("@kosa8/sdk/e2b", () => {
  return {
    Sandbox: {
      create: vi.fn(),
    },
  };
});

const { Sandbox } = await import("@kosa8/sdk/e2b");
const { Kosa8CodeExecutor } =
  await import("../../../src/code-mode/executor-kosa8.js");

function makeTool(name: string): Tool {
  return {
    name,
    description: "a tool",
    inputSchema: { type: "object", properties: {} },
  } as Tool;
}

interface FakeSandboxOptions {
  /** Lines handed to `commands.run`'s `onStdout` before it returns. */
  stdoutLines?: string[];
  exitCode?: number;
  stderr?: string;
  stdout?: string;
  /** Error thrown by `commands.run`, for timeout paths. */
  throwError?: Error;
}

/** A sandbox that records file writes and lets a test script the run. */
function makeSandbox(options: FakeSandboxOptions = {}) {
  const files = new Map<string, string>();
  const run = vi.fn(
    async (
      cmd: string,
      runOptions: {
        timeoutMs?: number;
        onStdout?: (data: string) => unknown;
      }
    ) => {
      for (const line of options.stdoutLines ?? []) {
        await runOptions.onStdout?.(line);
      }
      if (options.throwError) throw options.throwError;
      return {
        exitCode: options.exitCode ?? 0,
        stdout: options.stdout ?? "",
        stderr: options.stderr ?? "",
      };
    }
  );

  return {
    files: {
      write: async (path: string, data: string) => {
        files.set(path, data);
        return { path };
      },
    },
    commands: { run },
    kill: vi.fn(async () => true),
    /** Test hooks */
    filesMap: files,
    runMock: run,
  };
}

/** A client whose `demo` server exposes one tool that returns JSON text. */
function makeClient(toolResult: unknown = { ok: true }) {
  const callTool = vi.fn(async () => ({
    content: [{ type: "text", text: JSON.stringify(toolResult) }],
  }));

  const client = {
    getServerNames: () => ["demo"],
    getAllActiveSessions: () => ({
      demo: {
        connector: {
          tools: [makeTool("echo")],
          callTool,
        },
      },
    }),
    createAllSessions: vi.fn(async () => {}),
  } as unknown as MCPClient;

  return { client, callTool };
}

const createMock = Sandbox.create as unknown as ReturnType<typeof vi.fn>;

describe("Kosa8CodeExecutor", () => {
  beforeEach(() => {
    createMock.mockReset();
  });

  it("starts a node-template sandbox with the configured key and timeout", async () => {
    const sandbox = makeSandbox({
      stdout: "__MCP_RESULT_START__\n1\n__MCP_RESULT_END__",
    });
    createMock.mockResolvedValue(sandbox);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, {
      apiKey: "k8c_test",
      timeoutMs: 120000,
    });

    await executor.execute("return 1;");
    await executor.execute("return 2;");

    // One microVM per executor, reused across runs.
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith("node", {
      apiKey: "k8c_test",
      timeoutMs: 120000,
    });
  });

  it("runs the code with the given timeout and returns the captured result", async () => {
    const sandbox = makeSandbox({
      stdout: 'hello\n__MCP_RESULT_START__\n{"ok":true}\n__MCP_RESULT_END__\n',
    });
    createMock.mockResolvedValue(sandbox);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    const result = await executor.execute(
      "console.log('hello'); return {ok:true};",
      5000
    );

    expect(sandbox.runMock).toHaveBeenCalledWith(
      expect.stringMatching(/^node exec_\d+\.js$/),
      expect.objectContaining({ timeoutMs: 5000 })
    );
    expect(result.error).toBeNull();
    expect(result.result).toEqual({ ok: true });
    expect(result.logs.join("\n")).toContain("[Result captured]");
  });

  it("writes the shim and the user code into the sandbox", async () => {
    const sandbox = makeSandbox({
      stdout: "__MCP_RESULT_START__\nnull\n__MCP_RESULT_END__",
    });
    createMock.mockResolvedValue(sandbox);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    await executor.execute("return 'hello from the model';");

    const written = [...sandbox.filesMap.values()].join("\n");
    expect(written).toContain("global.__callMcpTool");
    expect(written).toContain('global["demo"] = {');
    expect(written).toContain('["echo"]: async');
    expect(written).toContain("return 'hello from the model';");
  });

  it("bridges a tool call back to the host and writes the result into the sandbox", async () => {
    const callId = "call123";
    let resultFile: string | undefined;
    const sandbox = makeSandbox({
      stdout: "__MCP_RESULT_START__\nnull\n__MCP_RESULT_END__",
    });
    // Capture what the host wrote for the tool call that the sandbox printed.
    const originalWrite = sandbox.files.write;
    sandbox.files.write = async (path: string, data: string) => {
      const written = await originalWrite(path, data);
      if (path.startsWith("/tmp/mcp_result_")) resultFile = data;
      return written;
    };
    createMock.mockResolvedValue(sandbox);
    const { client, callTool } = makeClient({ value: 42 });
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    sandbox.runMock.mockImplementation(async (_cmd, runOptions) => {
      await runOptions.onStdout?.(
        JSON.stringify({
          type: "__MCP_TOOL_CALL__",
          id: callId,
          server: "demo",
          tool: "echo",
          args: { text: "hi" },
        }) + "\n"
      );
      return {
        exitCode: 0,
        stdout: "__MCP_RESULT_START__\nnull\n__MCP_RESULT_END__",
        stderr: "",
      };
    });

    const result = await executor.execute("await demo.echo({ text: 'hi' });");

    expect(callTool).toHaveBeenCalledWith("echo", { text: "hi" });
    expect(JSON.parse(resultFile!)).toEqual({ data: { value: 42 } });
    expect(result.error).toBeNull();
  });

  it("reports a non-zero exit code as the error", async () => {
    const sandbox = makeSandbox({ exitCode: 1, stderr: "boom" });
    createMock.mockResolvedValue(sandbox);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    const result = await executor.execute("throw new Error('boom');");

    expect(result.error).toBe("boom");
    expect(result.result).toBeNull();
  });

  it("maps a sandbox timeout to a script timeout", async () => {
    const sandbox = makeSandbox({
      throwError: new Error("command timed out after 5000ms"),
    });
    createMock.mockResolvedValue(sandbox);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    const result = await executor.execute("while (true) {}", 5000);

    expect(result.error).toBe("Script execution timed out");
  });

  it("keeps the output of a sandbox that throws on a non-zero exit", async () => {
    // The kosa8 E2B shim throws CommandExitError instead of returning exitCode 1.
    const thrown = Object.assign(new Error("Command exited with code 1"), {
      exitCode: 1,
      stdout: "printed before failing",
      stderr: "the script failed",
    });
    const sandbox = makeSandbox({ throwError: thrown });
    createMock.mockResolvedValue(sandbox);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    const result = await executor.execute("throw new Error('nope');");

    expect(result.error).toBe("the script failed");
    expect(result.logs).toEqual([
      "printed before failing",
      "the script failed",
    ]);
  });

  it("deletes the sandbox on cleanup and starts a fresh one afterwards", async () => {
    const first = makeSandbox({
      stdout: "__MCP_RESULT_START__\n1\n__MCP_RESULT_END__",
    });
    const second = makeSandbox({
      stdout: "__MCP_RESULT_START__\n2\n__MCP_RESULT_END__",
    });
    createMock.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    await executor.execute("return 1;");
    await executor.cleanup();

    expect(first.kill).toHaveBeenCalledTimes(1);

    const result = await executor.execute("return 2;");
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(result.result).toBe(2);
  });

  it("does not create a sandbox for cleanup alone", async () => {
    const { client } = makeClient();
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    await executor.cleanup();

    expect(createMock).not.toHaveBeenCalled();
  });
});
