import type { E2BExecutorOptions, MCPClient } from "../core/node.js";
import {
  RemoteSandboxCodeExecutor,
  type RemoteSandboxClass,
} from "./executor-remote.js";

/**
 * E2B-based code executor using remote sandboxes.
 * Executes code in an E2B sandbox with tool calls proxied back to the host.
 */
export class E2BCodeExecutor extends RemoteSandboxCodeExecutor {
  protected readonly providerLabel = "E2B";
  protected readonly template = "base";

  constructor(client: MCPClient, options: E2BExecutorOptions) {
    super(client, options);
  }

  /**
   * Lazy load E2B Sandbox class.
   * This allows the library to work without E2B installed.
   */
  protected async loadSandboxClass(): Promise<RemoteSandboxClass> {
    try {
      // @ts-ignore - Optional dependency, may not be installed
      const e2b = await import("@e2b/code-interpreter");
      return e2b.Sandbox as unknown as RemoteSandboxClass;
    } catch {
      throw new Error(
        "@e2b/code-interpreter is not installed. " +
          "The E2B code executor requires this optional dependency. " +
          "Install it with: npm install @e2b/code-interpreter, pnpm add @e2b/code-interpreter, or bun add @e2b/code-interpreter"
      );
    }
  }
}
