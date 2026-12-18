import { describe, expect, it, vi } from "vitest";
import {
  buildStreamableHttpConfig,
  DEFAULT_PUBLIC_MCP_URL,
  extractToolPayload,
  filterReadOnlyTools,
  PublicMcpDiscoveryError,
  runReadOnlyArenaAudit,
  type MinimalMcpClient,
} from "../examples/streamable_http_public_discovery";

describe("streamable_http_public_discovery example helpers", () => {
  it("builds Streamable HTTP config and rejects non-HTTPS non-loopback URLs", () => {
    const cfg = buildStreamableHttpConfig();
    expect(cfg.mcpServers.publicArena.url).toBe(DEFAULT_PUBLIC_MCP_URL);
    expect(cfg.mcpServers.publicArena.preferSse).toBe(false);

    expect(() => buildStreamableHttpConfig("http://127.0.0.1:8787/mcp")).not.toThrow();
    expect(() => buildStreamableHttpConfig("http://api.battle.training/mcp")).toThrow(PublicMcpDiscoveryError);
    expect(() => buildStreamableHttpConfig("not-a-url")).toThrow(PublicMcpDiscoveryError);
  });

  it("filters out mutating tools and splits required vs optional schema params", () => {
    const filtered = filterReadOnlyTools([
      {
        name: "submit_bot",
        description: "Mutating write action",
        inputSchema: { properties: { code: { type: "string" } }, required: ["code"] },
      },
      {
        name: "get_ladder",
        description: "Read a public ladder",
        inputSchema: {
          properties: { slug: { type: "string" }, limit: { type: "number" } },
          required: ["slug"],
        },
      },
      { name: "list_ladders", description: "List open ladders" },
    ]);

    expect(filtered.map((t) => t.name)).toEqual(["get_ladder", "list_ladders"]);
    expect(filtered[0].requiredParams).toEqual(["slug"]);
    expect(filtered[0].optionalParams).toEqual(["limit"]);
  });

  it("prefers structuredContent, parses JSON text blocks, and throws on isError", () => {
    expect(
      extractToolPayload({ structuredContent: { ladders: ["tank"] } }, "list_ladders"),
    ).toEqual({ ladders: ["tank"] });

    expect(
      extractToolPayload({ content: [{ type: "text", text: '{"active":true}' }] }, "list_ladders"),
    ).toEqual({ active: true });

    expect(() =>
      extractToolPayload({ isError: true, content: [{ type: "text", text: "rate limited" }] }, "list_ladders"),
    ).toThrow(PublicMcpDiscoveryError);
  });

  it("blocks disallowed tools before session creation and always closes sessions on error", async () => {
    const closeAllSessions = vi.fn().mockResolvedValue(undefined);
    const createSession = vi.fn().mockResolvedValue({
      listTools: vi.fn().mockResolvedValue([{ name: "list_ladders", description: "List ladders" }]),
      callTool: vi.fn().mockRejectedValue(new Error("transport timeout")),
    });
    const client: MinimalMcpClient = { createSession, closeAllSessions };

    await expect(runReadOnlyArenaAudit(client, { toolName: "submit_bot" })).rejects.toThrow(
      PublicMcpDiscoveryError,
    );
    expect(createSession).not.toHaveBeenCalled();

    await expect(runReadOnlyArenaAudit(client, { toolName: "list_ladders" })).rejects.toThrow(
      "transport timeout",
    );
    expect(closeAllSessions).toHaveBeenCalledTimes(1);
  });
});
