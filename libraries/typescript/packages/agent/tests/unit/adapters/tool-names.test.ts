import { describe, expect, it, vi } from "vitest";

import { LangChainAdapter } from "../../../src/adapters/langchain_adapter.js";
import { NativeAdapter } from "../../../src/adapters/native_adapter.js";
import { providerToolName } from "../../../src/adapters/tool_names.js";

const PROVIDER_TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;

function fakeConnector(names: string[]) {
  return {
    tools: names.map((name) => ({
      name,
      description: `${name} tool`,
      inputSchema: { type: "object", properties: {} },
    })),
    initialize: vi.fn(),
    callTool: vi.fn(async () => ({ content: [] })),
  } as any;
}

const MCP_NAMES = [
  "search", // valid, unchanged
  "get-weather", // valid, unchanged
  "github.search_issues", // "." is allowed by MCP but rejected by providers
  "files/read",
  "날씨 조회", // non-ASCII name from an older server
  "2fa_verify",
  "x".repeat(80),
];

describe("providerToolName", () => {
  it("keeps names that providers already accept", () => {
    expect(providerToolName("search")).toBe("search");
    expect(providerToolName("get-weather")).toBe("get-weather");
    expect(providerToolName("2fa_verify")).toBe("2fa_verify");
  });

  it("makes other MCP names provider-safe", () => {
    expect(providerToolName("github.search_issues")).toBe(
      "github_search_issues"
    );
    expect(providerToolName("files/read")).toBe("files_read");
    expect(providerToolName("날씨 조회")).toBe("tool");
    expect(providerToolName(".2fa")).toBe("tool_2fa");
    expect(providerToolName("x".repeat(80))).toHaveLength(60);
  });
});

describe("adapter tool names", () => {
  it("NativeAdapter exposes provider-safe names and calls the MCP name", async () => {
    const connector = fakeConnector(MCP_NAMES);
    const adapter = new NativeAdapter();
    const entries = await adapter.createToolsFromConnectors([connector]);
    const names = entries.map((entry) => entry.name);

    for (const name of names) expect(name).toMatch(PROVIDER_TOOL_NAME);
    expect(new Set(names).size).toBe(names.length);
    expect(names.slice(0, 2)).toEqual(["search", "get-weather"]);

    const callTool = adapter.createCallTool();
    await callTool(names[2]!, {});
    await callTool(names[4]!, {});
    expect(connector.callTool).toHaveBeenNthCalledWith(
      1,
      "github.search_issues",
      {}
    );
    expect(connector.callTool).toHaveBeenNthCalledWith(2, "날씨 조회", {});
  });

  it("LangChainAdapter exposes provider-safe names and calls the MCP name", async () => {
    const connector = fakeConnector(MCP_NAMES);
    const tools = await new LangChainAdapter().createToolsFromConnectors([
      connector,
    ]);
    const names = tools.map((tool) => tool.name);

    for (const name of names) expect(name).toMatch(PROVIDER_TOOL_NAME);
    expect(new Set(names).size).toBe(names.length);

    await tools[3]!.invoke({});
    expect(connector.callTool).toHaveBeenCalledWith("files/read", {});
  });
});
