import { describe, expect, it, vi } from "vitest";
import { BaseCodeExecutor } from "../../../src/code-mode/executor.js";
import type { ExecutionResult } from "../../../src/code-mode/executor.js";
import { MCPClient } from "../../../src/core/node.js";

class TestExecutor extends BaseCodeExecutor {
  async execute(_code: string): Promise<ExecutionResult> {
    return { result: null, logs: [], error: null, execution_time: 0 };
  }
  async cleanup(): Promise<void> {}
  async connectMissing(): Promise<void> {
    await this.ensureServersConnected();
  }
}

describe("BaseCodeExecutor.ensureServersConnected", () => {
  it("only creates sessions for servers that have none", async () => {
    const client = new MCPClient({
      mcpServers: {
        a: { url: "http://localhost:1/a" },
        b: { url: "http://localhost:1/b" },
      },
    });
    const existing = { connector: { tools: [] } };
    client.sessions.a = existing as never;
    client.activeSessions.push("a");
    const createSession = vi
      .spyOn(client, "createSession")
      .mockResolvedValue({} as never);
    const createAllSessions = vi.spyOn(client, "createAllSessions");

    await new TestExecutor(client).connectMissing();

    expect(createSession).toHaveBeenCalledTimes(1);
    expect(createSession).toHaveBeenCalledWith("b");
    expect(createAllSessions).not.toHaveBeenCalled();
    expect(client.sessions.a).toBe(existing);
  });
});
