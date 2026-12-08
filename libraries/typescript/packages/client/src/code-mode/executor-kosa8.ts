import type { Kosa8ExecutorOptions, MCPClient } from "../core/node.js";
import {
  RemoteSandboxCodeExecutor,
  type RemoteSandboxClass,
} from "./executor-remote.js";

/**
 * kosa8 Cloud code executor using remote microVM sandboxes.
 * Executes code in a kosa8 sandbox with tool calls proxied back to the host.
 *
 * The `@kosa8/sdk/e2b` entry point mirrors the E2B `Sandbox` surface
 * (`create`, `commands.run`, `files.write`, `kill`), so the code-mode shim and
 * the host tool-call bridge work unchanged. The sandbox starts from kosa8's
 * `node` template, which ships Node.js 22.
 */
export class Kosa8CodeExecutor extends RemoteSandboxCodeExecutor {
  protected readonly providerLabel = "kosa8";
  protected readonly template = "node";

  constructor(client: MCPClient, options: Kosa8ExecutorOptions) {
    super(client, options);
  }

  /**
   * Lazy load the kosa8 Sandbox class.
   * This allows the library to work without kosa8 installed.
   */
  protected async loadSandboxClass(): Promise<RemoteSandboxClass> {
    try {
      // @ts-ignore - Optional dependency, may not be installed
      const kosa8 = await import("@kosa8/sdk/e2b");
      return kosa8.Sandbox as unknown as RemoteSandboxClass;
    } catch {
      throw new Error(
        "@kosa8/sdk is not installed. " +
          "The kosa8 code executor requires this optional dependency. " +
          "Install it with: npm install @kosa8/sdk, pnpm add @kosa8/sdk, or bun add @kosa8/sdk"
      );
    }
  }
}
