import { describe, it, expect } from "vitest";
import {
  Kosa8CodeExecutor,
  MCPClient,
  VMCodeExecutor,
} from "../../../src/core/node.js";

describe("code mode executor selection", () => {
  it("selects the kosa8 executor when an API key is provided", () => {
    const client = new MCPClient(
      {},
      {
        codeMode: {
          enabled: true,
          executor: "kosa8",
          executorOptions: { apiKey: "k8c_test" },
        },
      }
    );

    expect((client as any)._ensureCodeExecutor()).toBeInstanceOf(
      Kosa8CodeExecutor
    );
  });

  it("falls back to the VM executor when the kosa8 API key is missing", () => {
    const client = new MCPClient(
      {},
      {
        codeMode: { enabled: true, executor: "kosa8" },
      }
    );

    expect((client as any)._ensureCodeExecutor()).toBeInstanceOf(
      VMCodeExecutor
    );
  });
});
