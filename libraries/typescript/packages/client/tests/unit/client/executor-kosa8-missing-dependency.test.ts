import { describe, it, expect, vi } from "vitest";
import type { MCPClient } from "../../../src/core/node.js";

/**
 * Simulates a project that selects the kosa8 executor without installing the
 * optional `@kosa8/sdk` dependency.
 */
vi.mock("@kosa8/sdk/e2b", () => {
  throw new Error("Cannot find module '@kosa8/sdk/e2b'");
});

const { Kosa8CodeExecutor } =
  await import("../../../src/code-mode/executor-kosa8.js");

describe("Kosa8CodeExecutor without @kosa8/sdk", () => {
  it("explains which dependency to install", async () => {
    const client = {
      getServerNames: () => [],
      getAllActiveSessions: () => ({}),
    } as unknown as MCPClient;
    const executor = new Kosa8CodeExecutor(client, { apiKey: "k8c_test" });

    const result = await executor.execute("return 1;");

    expect(result.error).toContain("@kosa8/sdk is not installed");
    expect(result.error).toContain("npm install @kosa8/sdk");
  });
});
