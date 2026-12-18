/**
 * LLM-free programmatic tool discovery and read-only execution against a zero-auth
 * public Streamable HTTP MCP server using the mcp-use TypeScript SDK.
 */

export const DEFAULT_PUBLIC_MCP_URL = "https://api.battle.training/mcp";

export const READ_ONLY_ARENA_TOOLS = new Set<string>([
  "list_ladders",
  "get_ladder",
  "get_rules",
  "get_bot",
  "list_matches",
  "get_live",
]);

export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

export interface McpToolCallBlock {
  type: string;
  text?: string;
}

export interface McpToolCallResult {
  content?: McpToolCallBlock[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface MinimalMcpSession {
  listTools(): Promise<McpToolDescriptor[]>;
  callTool(name: string, args?: Record<string, unknown>): Promise<McpToolCallResult>;
}

export interface MinimalMcpClient {
  createSession(serverName: string): Promise<MinimalMcpSession>;
  closeAllSessions(): Promise<void>;
}

export class PublicMcpDiscoveryError extends Error {
  public readonly toolName?: string;

  constructor(message: string, toolName?: string) {
    super(message);
    this.name = "PublicMcpDiscoveryError";
    this.toolName = toolName;
  }
}

export function buildStreamableHttpConfig(
  url: string = DEFAULT_PUBLIC_MCP_URL,
  serverName: string = "publicArena",
): { mcpServers: Record<string, { url: string; preferSse: boolean }> } {
  const trimmed = url.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new PublicMcpDiscoveryError(`Invalid Streamable HTTP MCP URL: ${url}`);
  }
  const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
    throw new PublicMcpDiscoveryError("Public Streamable HTTP MCP endpoints must use https:// (or localhost http://).");
  }
  return {
    mcpServers: {
      [serverName]: {
        url: trimmed,
        preferSse: false,
      },
    },
  };
}

export function filterReadOnlyTools(
  tools: readonly McpToolDescriptor[],
  allowlist: ReadonlySet<string> = READ_ONLY_ARENA_TOOLS,
): Array<{ name: string; description: string; requiredParams: string[]; optionalParams: string[] }> {
  return tools
    .filter((tool) => allowlist.has(tool.name))
    .map((tool) => {
      const props = Object.keys(tool.inputSchema?.properties ?? {});
      const reqSet = new Set(tool.inputSchema?.required ?? []);
      return {
        name: tool.name,
        description: (tool.description ?? "").trim(),
        requiredParams: props.filter((p) => reqSet.has(p)).sort(),
        optionalParams: props.filter((p) => !reqSet.has(p)).sort(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function extractToolPayload(result: McpToolCallResult, toolName: string): unknown {
  if (result.isError) {
    const detail = (result.content ?? [])
      .map((b) => b.text ?? "")
      .filter(Boolean)
      .join("\n") || "Remote MCP tool returned isError=true";
    throw new PublicMcpDiscoveryError(detail, toolName);
  }
  if (result.structuredContent && Object.keys(result.structuredContent).length > 0) {
    return result.structuredContent;
  }
  const text = (result.content ?? [])
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("\n")
    .trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function runReadOnlyArenaAudit(
  client: MinimalMcpClient,
  options: {
    serverName?: string;
    toolName?: string;
    args?: Record<string, unknown>;
    allowlist?: ReadonlySet<string>;
  } = {},
): Promise<{
  discoveredReadOnlyTools: ReturnType<typeof filterReadOnlyTools>;
  calledTool: string;
  payload: unknown;
}> {
  const serverName = options.serverName ?? "publicArena";
  const toolName = options.toolName ?? "list_ladders";
  const allowlist = options.allowlist ?? READ_ONLY_ARENA_TOOLS;

  if (!allowlist.has(toolName)) {
    throw new PublicMcpDiscoveryError(
      `Refusing non-allowlisted or mutating tool '${toolName}' during read-only discovery.`,
      toolName,
    );
  }

  try {
    const session = await client.createSession(serverName);
    const allTools = await session.listTools();
    const discoveredReadOnlyTools = filterReadOnlyTools(allTools, allowlist);
    const callResult = await session.callTool(toolName, options.args ?? {});
    const payload = extractToolPayload(callResult, toolName);
    return {
      discoveredReadOnlyTools,
      calledTool: toolName,
      payload,
    };
  } finally {
    await client.closeAllSessions();
  }
}
