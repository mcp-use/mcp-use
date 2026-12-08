import type { Tool } from "@modelcontextprotocol/client";
import type { MCPClient } from "../core/node.js";
import { logger } from "../utils/logging.js";
import { BaseCodeExecutor, type ExecutionResult } from "./executor.js";

/**
 * The part of a remote sandbox that code mode needs: write the wrapped script,
 * run it while streaming stdout, and delete the sandbox when done.
 */
export interface RemoteSandbox {
  files: {
    write(path: string, data: string): Promise<unknown>;
  };
  commands: {
    run(
      cmd: string,
      options: {
        timeoutMs?: number;
        onStdout?: (data: string) => unknown;
      }
    ): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  };
  kill(): Promise<unknown>;
}

/**
 * A provider's sandbox class, as loaded from its optional dependency. Every
 * built-in provider (E2B, kosa8) accepts a template name and options here.
 */
export interface RemoteSandboxClass {
  create(
    template: string,
    options: { apiKey: string; timeoutMs: number }
  ): Promise<RemoteSandbox>;
}

/**
 * Configuration shared by the cloud sandbox executors.
 */
export interface RemoteSandboxExecutorOptions {
  /** API key for the sandbox provider (required). */
  apiKey: string;
  /** Sandbox lifetime and execution timeout in milliseconds. Default: 300000 (5 minutes) */
  timeoutMs?: number;
}

/**
 * Shared implementation for executors that run code in a remote sandbox.
 *
 * Subclasses only say which provider to load and which template to start;
 * the wrapper, the `search_tools` helper, the host tool-call bridge and the
 * sandbox lifecycle are the same for every provider.
 */
export abstract class RemoteSandboxCodeExecutor extends BaseCodeExecutor {
  protected sandbox: RemoteSandbox | null = null;
  protected timeoutMs: number;
  protected apiKey: string;
  private sandboxClass: RemoteSandboxClass | null = null;

  /** Name used in log lines and errors, for example `"E2B"`. */
  protected abstract readonly providerLabel: string;

  /** Template a new sandbox starts from, for example `"base"`. */
  protected abstract readonly template: string;

  constructor(client: MCPClient, options: RemoteSandboxExecutorOptions) {
    super(client);
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 300000; // Default: 5 minutes
  }

  /**
   * Load the provider's optional dependency. Called once, on first execution.
   */
  protected abstract loadSandboxClass(): Promise<RemoteSandboxClass>;

  /**
   * Get or create the dedicated sandbox for code execution.
   */
  private async getOrCreateSandbox(): Promise<RemoteSandbox> {
    if (this.sandbox) return this.sandbox;

    if (!this.sandboxClass) {
      this.sandboxClass = await this.loadSandboxClass();
    }
    logger.debug(
      `Starting ${this.providerLabel} sandbox for code execution...`
    );

    this.sandbox = await this.sandboxClass.create(this.template, {
      apiKey: this.apiKey,
      timeoutMs: this.timeoutMs,
    });

    return this.sandbox;
  }

  /**
   * Generate the shim code that exposes tools to the sandbox environment.
   * Creates a bridge that intercepts tool calls and sends them back to host.
   */
  private generateShim(tools: Record<string, Tool[]>): string {
    let shim = `
// MCP Bridge Shim
global.__callMcpTool = async (server, tool, args) => {
    const id = Math.random().toString(36).substring(7);
    console.log(JSON.stringify({
        type: '__MCP_TOOL_CALL__',
        id,
        server,
        tool,
        args
    }));
    
    const resultPath = \`/tmp/mcp_result_\${id}.json\`;
    const fs = require('fs');
    
    // Poll for result file
    let attempts = 0;
    while (attempts < 300) { // 30 seconds timeout
        if (fs.existsSync(resultPath)) {
            const content = fs.readFileSync(resultPath, 'utf8');
            const result = JSON.parse(content);
            fs.unlinkSync(resultPath); // Clean up
            
            if (result.error) {
                throw new Error(result.error);
            }
            return result.data;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
        attempts++;
    }
    throw new Error('Tool execution timed out');
};

// Global search_tools helper
global.search_tools = async (query, detailLevel = 'full') => {
    const allTools = ${JSON.stringify(
      Object.entries(tools).flatMap(([server, serverTools]) =>
        serverTools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          server,
          input_schema: tool.inputSchema,
        }))
      )
    )};
    
    const filtered = allTools.filter(tool => {
        if (!query) return true;
        const q = query.toLowerCase();
        return tool.name.toLowerCase().includes(q) || 
               (tool.description && tool.description.toLowerCase().includes(q));
    });
    
    if (detailLevel === 'names') {
        return filtered.map(t => ({ name: t.name, server: t.server }));
    } else if (detailLevel === 'descriptions') {
        return filtered.map(t => ({ name: t.name, server: t.server, description: t.description }));
    }
    return filtered;
};
`;

    // Generate namespaces for each server
    for (const [serverName, serverTools] of Object.entries(tools)) {
      // Skip empty tool lists
      if (!serverTools || serverTools.length === 0) continue;

      // Create safe server name for JS identifier (replace hyphens etc)
      const safeServerName = serverName.replace(/[^a-zA-Z0-9_]/g, "_");

      // Serialize names so quotes and other special characters stay valid in the generated code
      const escapedServerName = JSON.stringify(serverName);
      const escapedSafeServerName = JSON.stringify(safeServerName);

      shim += `
global[${escapedServerName}] = {`;

      for (const tool of serverTools) {
        const escapedToolName = JSON.stringify(tool.name);
        shim += `
    [${escapedToolName}]: async (args) => await global.__callMcpTool(${escapedServerName}, ${escapedToolName}, args),`;
      }

      shim += `
};
`;

      if (safeServerName !== serverName) {
        shim += `
// Also expose as safe name if different
global[${escapedSafeServerName}] = global[${escapedServerName}];
`;
      }
    }

    return shim;
  }

  /**
   * Build the tool catalog for the shim.
   * Returns a map of server names to their available tools.
   */
  private buildToolCatalog(): Record<string, Tool[]> {
    const catalog: Record<string, Tool[]> = {};
    const namespaces = this.getToolNamespaces();

    for (const { serverName, tools } of namespaces) {
      catalog[serverName] = tools;
    }

    return catalog;
  }

  /**
   * Execute JavaScript/TypeScript code in the remote sandbox with MCP tool
   * access. Tool calls are proxied back to the host via the bridge pattern.
   *
   * @param code - Code to execute
   * @param timeout - Execution timeout in milliseconds (default: 30000)
   */
  async execute(code: string, timeout = 30000): Promise<ExecutionResult> {
    const startTime = Date.now();
    let result: any = null;
    let error: string | null = null;
    let logs: string[] = [];

    try {
      // Ensure all servers are connected
      await this.ensureServersConnected();

      // Get or create sandbox
      const sandbox = await this.getOrCreateSandbox();

      // Build tool catalog and generate shim
      const toolCatalog = this.buildToolCatalog();
      const shim = this.generateShim(toolCatalog);

      // Write code to a file, wrapping it to capture the return value
      // Inject shim before user code
      const wrappedCode = `
${shim}

(async () => {
    try {
        const func = async () => {
            ${code}
        };
        const result = await func();
        console.log('__MCP_RESULT_START__');
        console.log(JSON.stringify(result));
        console.log('__MCP_RESULT_END__');
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
`;

      const filename = `exec_${Date.now()}.js`;
      await sandbox.files.write(filename, wrappedCode);

      // Execute the file
      const execution = await sandbox.commands.run(`node ${filename}`, {
        timeoutMs: timeout,
        onStdout: async (data: string) => {
          // Check for tool calls
          try {
            const lines = data.split("\n");
            for (const line of lines) {
              if (line.trim().startsWith('{"type":"__MCP_TOOL_CALL__"')) {
                const call = JSON.parse(line);
                if (call.type === "__MCP_TOOL_CALL__") {
                  // Execute tool on host
                  try {
                    logger.debug(
                      `[${this.providerLabel} Bridge] Calling tool ${call.server}.${call.tool}`
                    );

                    // Get the session and call the tool
                    const activeSessions = this.client.getAllActiveSessions();
                    const session = activeSessions[call.server];

                    if (!session) {
                      throw new Error(`Server ${call.server} not found`);
                    }

                    const toolResult = await session.connector.callTool(
                      call.tool,
                      call.args
                    );

                    // Extract result from MCP response
                    let extractedResult: any = toolResult;
                    if (toolResult.content && toolResult.content.length > 0) {
                      const item = toolResult.content[0];
                      if (item.type === "text") {
                        try {
                          extractedResult = JSON.parse(item.text);
                        } catch {
                          extractedResult = item.text;
                        }
                      } else {
                        extractedResult = item;
                      }
                    }

                    // Write result back to sandbox
                    const resultPath = `/tmp/mcp_result_${call.id}.json`;
                    await sandbox.files.write(
                      resultPath,
                      JSON.stringify({ data: extractedResult })
                    );
                  } catch (err: any) {
                    logger.error(
                      `[${this.providerLabel} Bridge] Tool execution failed: ${err.message}`
                    );
                    // Write error back to sandbox
                    const resultPath = `/tmp/mcp_result_${call.id}.json`;
                    await sandbox.files.write(
                      resultPath,
                      JSON.stringify({
                        error: err.message || String(err),
                      })
                    );
                  }
                }
              }
            }
          } catch (e) {
            // Ignore parsing errors for non-JSON lines
          }
        },
      });

      logs = [execution.stdout, execution.stderr].filter(Boolean);

      if (execution.exitCode !== 0) {
        error = execution.stderr || "Execution failed";
      } else {
        const stdout = execution.stdout;
        const startMarker = "__MCP_RESULT_START__";
        const endMarker = "__MCP_RESULT_END__";

        const startIndex = stdout.indexOf(startMarker);
        const endIndex = stdout.indexOf(endMarker);

        if (startIndex !== -1 && endIndex !== -1) {
          const jsonStr = stdout
            .substring(startIndex + startMarker.length, endIndex)
            .trim();
          try {
            result = JSON.parse(jsonStr);
          } catch (e) {
            result = jsonStr;
          }

          // Clean logs - remove result block and tool calls
          logs = logs.map((log) => {
            let cleaned = log.replace(
              new RegExp(startMarker + "[\\s\\S]*?" + endMarker),
              "[Result captured]"
            );
            // Also hide the raw tool call JSON lines from user logs to keep it clean
            cleaned = cleaned
              .split("\n")
              .filter((l) => !l.includes("__MCP_TOOL_CALL__"))
              .join("\n");
            return cleaned;
          });
        }
      }
    } catch (e: any) {
      error = e.message || String(e);

      // Some sandboxes throw on a non-zero exit instead of returning the
      // command result. Keep the output the command produced.
      if (typeof e?.exitCode === "number") {
        logs = [e.stdout, e.stderr].filter(Boolean);
        error = e.stderr || e.error || error;
      }

      // Check for timeout
      if (error && (error.includes("timeout") || error.includes("timed out"))) {
        error = "Script execution timed out";
      }
    }

    return {
      result,
      logs,
      error,
      execution_time: (Date.now() - startTime) / 1000,
    };
  }

  /**
   * Clean up the remote sandbox.
   * Should be called when the executor is no longer needed.
   */
  async cleanup(): Promise<void> {
    if (this.sandbox) {
      try {
        await this.sandbox.kill();
        this.sandbox = null;
        logger.debug(`${this.providerLabel} code execution sandbox stopped`);
      } catch (error) {
        logger.error(
          `Failed to stop ${this.providerLabel} code execution sandbox:`,
          error
        );
      }
    }
  }
}
