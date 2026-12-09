import type { StructuredToolInterface } from "@langchain/core/tools";
import type {
  CallToolResult,
  Tool as MCPTool,
  Resource,
  Prompt,
} from "@modelcontextprotocol/client";
import type { BaseConnector } from "@mcp-use/client";

import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import { logger } from "@mcp-use/client";
import { BaseAdapter } from "./base.js";
import { providerToolName } from "./tool_names.js";

function schemaToZod(schema: unknown): z.ZodType {
  try {
    // MCP tool inputSchema is JSON Schema; Zod 4 converts natively.
    return z.fromJSONSchema(schema as Record<string, unknown>);
  } catch (err) {
    logger.warn(`Failed to convert JSON schema to Zod: ${err}`);
    return z.any();
  }
}

function sanitizeToolName(name: string): string {
  return name
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .toLowerCase()
    .replace(/^_+|_+$/g, "");
}

/** Converts MCP tools, resources, and prompts into LangChain structured tools. */
export class LangChainAdapter extends BaseAdapter<StructuredToolInterface> {
  private usedToolNames: Set<string> = new Set();

  /**
   * @param disallowedTools - MCP tool names to omit during conversion.
   */
  constructor(disallowedTools: string[] = []) {
    super(disallowedTools);
  }

  private reserveName(name: string, kind?: "resource" | "prompt"): string {
    if (!this.usedToolNames.has(name)) {
      this.usedToolNames.add(name);
      return name;
    }
    if (kind) {
      const prefixed = `${kind}_${name}`;
      if (!this.usedToolNames.has(prefixed)) {
        this.usedToolNames.add(prefixed);
        return prefixed;
      }
      // Both base name and prefixed name are taken; fall back to a numeric suffix.
      let i = 2;
      while (this.usedToolNames.has(`${prefixed}_${i}`)) i++;
      const fallback = `${prefixed}_${i}`;
      this.usedToolNames.add(fallback);
      return fallback;
    }
    // No kind: use a numeric suffix to avoid collision.
    let i = 2;
    while (this.usedToolNames.has(`${name}_${i}`)) i++;
    const fallback = `${name}_${i}`;
    this.usedToolNames.add(fallback);
    return fallback;
  }

  /**
   * Converts MCP tools from all connectors and resets name deduplication.
   *
   * @param connectors - Connected MCP connectors.
   * @returns LangChain structured tools.
   */
  public override async createToolsFromConnectors(
    connectors: BaseConnector[]
  ): Promise<StructuredToolInterface[]> {
    // Reset names at the start of each loading cycle.
    this.usedToolNames.clear();
    return super.createToolsFromConnectors(connectors);
  }

  /**
   * Convert a single MCP tool specification into a LangChainJS structured tool.
   */
  protected convertTool(
    mcpTool: MCPTool,
    connector: BaseConnector
  ): StructuredToolInterface | null {
    // Filter out disallowed tools early.
    if (this.disallowedTools.includes(mcpTool.name)) {
      return null;
    }

    // Derive a strict Zod schema for the tool's arguments.
    const argsSchema: z.ZodType = mcpTool.inputSchema
      ? schemaToZod(mcpTool.inputSchema)
      : z.object({}).optional();

    const toolName = this.reserveName(providerToolName(mcpTool.name ?? "tool"));
    const tool = new DynamicStructuredTool({
      name: toolName,
      description: mcpTool.description ?? "", // Blank is acceptable but discouraged.
      schema: argsSchema,
      func: async (input: Record<string, any>): Promise<string> => {
        logger.debug(
          `MCP tool "${mcpTool.name}" received input: ${JSON.stringify(input)}`
        );
        try {
          const result: CallToolResult = await connector.callTool(
            mcpTool.name,
            input
          );
          return JSON.stringify(result);
        } catch (err: any) {
          logger.error(`Error executing MCP tool: ${err.message}`);
          return `Error executing MCP tool: ${String(err)}`;
        }
      },
    });

    return tool;
  }

  /**
   * Convert a single MCP resource into a LangChainJS structured tool.
   * Each resource becomes an async tool that returns its content when called.
   */
  protected convertResource(
    mcpResource: Resource,
    connector: BaseConnector
  ): StructuredToolInterface | null {
    const resourceBaseName =
      sanitizeToolName(mcpResource.name || mcpResource.uri) || "resource";
    const resourceName = this.reserveName(resourceBaseName, "resource");
    const resourceUri = mcpResource.uri;

    const tool = new DynamicStructuredTool({
      name: resourceName,
      description:
        mcpResource.description ||
        `Return the content of the resource located at URI ${resourceUri}.`,
      schema: z.object({}).optional(), // Resources take no arguments
      func: async (): Promise<string> => {
        logger.debug(`Resource tool: "${resourceName}" called`);
        try {
          const result = await connector.readResource(resourceUri);
          if (result.contents && result.contents.length > 0) {
            return result.contents
              .map((content: any) => {
                if (typeof content === "string") {
                  return content;
                }
                if (content.text) {
                  return content.text;
                }
                if (content.uri) {
                  return content.uri;
                }
                return JSON.stringify(content);
              })
              .join("\n");
          }
          return "Resource is empty or unavailable";
        } catch (err: any) {
          logger.error(`Error reading resource: ${err.message}`);
          return `Error reading resource: ${String(err)}`;
        }
      },
    });

    return tool;
  }

  /**
   * Convert a single MCP prompt into a LangChainJS structured tool.
   * The resulting tool executes getPrompt on the connector with the prompt's name
   * and the user-provided arguments (if any).
   */
  protected convertPrompt(
    mcpPrompt: Prompt,
    connector: BaseConnector
  ): StructuredToolInterface | null {
    // Build Zod schema from prompt arguments
    let argsSchema: z.ZodType = z.object({}).optional();

    if (mcpPrompt.arguments && mcpPrompt.arguments.length > 0) {
      const schemaFields: Record<string, z.ZodType> = {};
      for (const arg of mcpPrompt.arguments) {
        // All arguments default to string type since type is not available in Prompt definition
        // (Note: MCP spec includes type, but SDK TypeScript types don't)
        const zodType: z.ZodType = z.string();

        if (arg.required !== false) {
          schemaFields[arg.name] = zodType;
        } else {
          schemaFields[arg.name] = zodType.optional();
        }
      }
      argsSchema =
        Object.keys(schemaFields).length > 0
          ? z.object(schemaFields)
          : z.object({}).optional();
    }

    const promptBaseName =
      sanitizeToolName(mcpPrompt.name || "prompt") || "prompt";
    const promptName = this.reserveName(promptBaseName, "prompt");
    const tool = new DynamicStructuredTool({
      name: promptName,
      description: mcpPrompt.description || "",
      schema: argsSchema,
      func: async (input: Record<string, any>): Promise<string> => {
        logger.debug(
          `Prompt tool: "${mcpPrompt.name}" called with args: ${JSON.stringify(input)}`
        );
        try {
          const result = await connector.getPrompt(mcpPrompt.name, input);
          if (result.messages && result.messages.length > 0) {
            return result.messages
              .map((msg: any) => {
                if (typeof msg === "string") {
                  return msg;
                }
                if (msg.content) {
                  return typeof msg.content === "string"
                    ? msg.content
                    : JSON.stringify(msg.content);
                }
                return JSON.stringify(msg);
              })
              .join("\n");
          }
          return "Prompt returned no messages";
        } catch (err: any) {
          logger.error(`Error getting prompt: ${err.message}`);
          return `Error getting prompt: ${String(err)}`;
        }
      },
    });

    return tool;
  }
}
