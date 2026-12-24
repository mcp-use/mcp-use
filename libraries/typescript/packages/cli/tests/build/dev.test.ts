/**
 * e2e tests for runDev: a real Vite dev server + module runner serving the
 * fixture over HTTP, including edit-triggered reload and error resilience.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runDev } from "../../src/toolchain/index.js";
import type { DevOptions } from "../../src/toolchain/dev.js";
import {
  bindBasicToolToView,
  copyFixture,
  getFreePort,
  listToolNames,
  mcpRequest,
  occupyPort,
  removeDir,
  waitFor,
} from "./helpers.js";

// Controllable tunnel state. Tests flip `url` to pin the tunnel-gated CORS
// contract on Vite module URLs.
const tunnelState = vi.hoisted(() => ({ url: null as string | null }));
vi.mock("@mcp-use/tunnel", () => ({
  createTunnelManager: () => ({
    start: async (port: number) => {
      tunnelState.url = `https://fake.local.mcp-use.run`;
      void port;
      return { url: tunnelState.url, subdomain: "fake" };
    },
    stop: async () => {
      tunnelState.url = null;
    },
    status: () => ({ url: tunnelState.url }),
  }),
}));

interface DevHandle {
  url: string;
  logs: readonly string[];
  stop: () => Promise<void>;
}

const cleanups: (() => Promise<void> | void)[] = [];
let originalMcpUrl: string | undefined;
let originalPort: string | undefined;

beforeEach(() => {
  originalMcpUrl = process.env["MCP_URL"];
  originalPort = process.env["PORT"];
});

afterEach(async () => {
  tunnelState.url = null;
  const errors: unknown[] = [];
  try {
    while (cleanups.length > 0) {
      try {
        await cleanups.pop()?.();
      } catch (error) {
        errors.push(error);
      }
    }
  } finally {
    if (originalMcpUrl === undefined) {
      delete process.env["MCP_URL"];
    } else {
      process.env["MCP_URL"] = originalMcpUrl;
    }
    if (originalPort === undefined) {
      delete process.env["PORT"];
    } else {
      process.env["PORT"] = originalPort;
    }
  }
  if (errors.length === 1) {
    throw errors[0];
  }
  if (errors.length > 1) {
    throw new AggregateError(errors, "test cleanup failed");
  }
});

/** Start runDev in-process and wait for the ready log to learn the URL. */
async function startDev(
  cwd: string,
  port: number,
  host?: string,
  inspector?: boolean,
  directories: Pick<DevOptions, "viewsDir" | "mcpDir" | "tunnel"> = {}
): Promise<DevHandle> {
  const lines: string[] = [];
  const logSpy = vi
    .spyOn(console, "log")
    .mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  const warnSpy = vi
    .spyOn(console, "warn")
    .mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });

  const controller = new AbortController();
  const done = runDev({
    cwd,
    port,
    ...(host !== undefined && { host }),
    ...(inspector !== undefined && { inspector }),
    ...directories,
    signal: controller.signal,
  });
  // Surface startup failures instead of hanging in waitFor.
  let startupError: unknown;
  done.catch((error: unknown) => (startupError = error));

  try {
    const endpointLine = await waitFor(async () => {
      if (startupError !== undefined) throw startupError;
      return lines.find((l) => l.includes("MCP endpoint"));
    });
    const url = /(https?:\/\/\S+)/.exec(endpointLine)?.[1];
    if (url === undefined) throw new Error(`no URL in: ${endpointLine}`);
    return {
      url,
      logs: lines,
      stop: async () => {
        controller.abort();
        await done;
        logSpy.mockRestore();
        warnSpy.mockRestore();
      },
    };
  } catch (error) {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    controller.abort();
    await done.catch(() => {});
    throw error;
  }
}

function installFakeInspector(cwd: string): void {
  const projectManifestPath = join(cwd, "package.json");
  const projectManifest = JSON.parse(readFileSync(projectManifestPath, "utf8"));
  projectManifest.devDependencies = {
    ...projectManifest.devDependencies,
    "@mcp-use/inspector": "test",
  };
  writeFileSync(projectManifestPath, JSON.stringify(projectManifest));
  const packageRoot = join(cwd, "node_modules", "@mcp-use", "inspector");
  mkdirSync(packageRoot, { recursive: true });
  writeFileSync(
    join(packageRoot, "package.json"),
    JSON.stringify({
      name: "@mcp-use/inspector",
      type: "module",
      exports: { ".": "./index.js" },
    })
  );
  writeFileSync(
    join(packageRoot, "index.js"),
    `export function mountInspector(options) {
  return async (request) => {
    const url = new URL(request.url);
    const prefix = options.basePath + "/inspector";
    if (url.pathname === prefix + "/config.json") {
      return Response.json({ autoConnectUrl: options.autoConnectUrl, logPrefix: options.logPrefix });
    }
    if (url.pathname === prefix || url.pathname.startsWith(prefix + "/")) {
      return new Response("mounted:" + options.basePath, {
        headers: { "content-type": "text/html" },
      });
    }
    return new Response("Not Found", { status: 404 });
  };
}
`
  );
}

function writeOAuthEntry(cwd: string, basePath = "/mcp"): void {
  writeFileSync(
    join(cwd, "src", "index.ts"),
    `import { MCPServer } from "mcp-use";
import { oauthCustomProvider } from "mcp-use/oauth";

const oauth = oauthCustomProvider({
  createTokenVerifier: (resource) => ({
    verifyAccessToken: async (token) => ({
      token,
      clientId: "cli-dev-test",
      scopes: [],
      expiresAt: Date.now() / 1000 + 60,
      resource,
    }),
  }),
  oauthMetadata: { issuer: "https://issuer.example.test" },
  mapAuthInfo: () => ({
    user: { id: "user-1" },
    payload: { sub: "user-1" },
    permissions: [],
  }),
});

export default new MCPServer({
  name: "oauth-cli-dev-test",
  version: "1.0.0",
  basePath: "${basePath}",
  oauth,
});
`
  );
}

describe("runDev", () => {
  it("ignores duplicate shutdown signals until async teardown finishes", async () => {
    const cwd = copyFixture("dev-duplicate-shutdown-signal");
    cleanups.push(() => removeDir(cwd));

    const existingSigint = new Set(process.listeners("SIGINT"));
    const dev = await startDev(cwd, await getFreePort());
    cleanups.push(dev.stop);
    const sigint = process
      .listeners("SIGINT")
      .find((listener) => !existingSigint.has(listener));
    expect(sigint).toBeDefined();

    sigint?.("SIGINT");
    expect(process.listeners("SIGINT")).toContain(sigint);
    sigint?.("SIGINT");

    await dev.stop();
    expect(process.listeners("SIGINT")).not.toContain(sigint);
  });

  it("omits invalid skills on reload while preserving valid siblings", async () => {
    const cwd = copyFixture("dev-skills");
    const skillDir = join(cwd, "skills", "refunds");
    mkdirSync(join(skillDir, "references"), { recursive: true });
    const skillFile = join(skillDir, "SKILL.md");
    writeFileSync(
      skillFile,
      "---\nname: refunds\ndescription: Process refunds\n---\n# v1\n"
    );
    const policyFile = join(skillDir, "references", "policy.md");
    writeFileSync(policyFile, "Refund policy v1\n");
    const siblingDir = join(cwd, "skills", "shipping");
    mkdirSync(siblingDir, { recursive: true });
    writeFileSync(
      join(siblingDir, "SKILL.md"),
      "---\nname: shipping\ndescription: Track shipments\n---\n# Shipping\n"
    );
    const dev = await startDev(cwd, await getFreePort(), undefined, false);
    cleanups.push(dev.stop, () => removeDir(cwd));

    expect(await mcpRequest(dev.url, "skills/list")).toMatchObject({
      result: {
        skills: [
          { uri: "skill://refunds/SKILL.md" },
          { uri: "skill://shipping/SKILL.md" },
        ],
      },
    });

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => errorSpy.mockRestore());
    writeFileSync(skillFile, "---\nname: wrong\ndescription: Invalid\n---\n");
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "skills/list");
      const result = body["result"] as {
        skills?: Array<{ frontmatter?: { name?: string } }>;
      };
      return result.skills?.length === 1 &&
        result.skills[0]?.frontmatter?.name === "shipping"
        ? true
        : undefined;
    });
    const reloadError = errorSpy.mock.calls.find((call) =>
      String(call[0]).includes("invalid skill omitted")
    );
    expect(reloadError).toHaveLength(1);
    expect(String(reloadError?.[0])).not.toContain("\n");
    expect(
      await mcpRequest(dev.url, "resources/read", {
        uri: "skill://refunds/references/policy.md",
      })
    ).toHaveProperty("error");

    writeFileSync(
      skillFile,
      "---\nname: refunds\ndescription: Updated refunds\n---\n# v2\n"
    );
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "skills/list");
      const result = body["result"] as {
        skills?: Array<{ frontmatter?: { description?: string } }>;
      };
      return result.skills?.some(
        (skill) => skill.frontmatter?.description === "Updated refunds"
      )
        ? true
        : undefined;
    });

    errorSpy.mockClear();
    writeFileSync(skillFile, "");
    writeFileSync(
      skillFile,
      "---\nname: refunds\ndescription: Atomically updated refunds\n---\n# v3\n"
    );
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "skills/list");
      const result = body["result"] as {
        skills?: Array<{ frontmatter?: { description?: string } }>;
      };
      return result.skills?.[0]?.frontmatter?.description ===
        "Atomically updated refunds"
        ? true
        : undefined;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(errorSpy).not.toHaveBeenCalled();

    const addedSkillDir = join(cwd, "skills", "returns");
    const addedSkillFile = join(addedSkillDir, "SKILL.md");
    mkdirSync(addedSkillDir, { recursive: true });
    writeFileSync(
      addedSkillFile,
      "---\nname: returns\ndescription: Process returns\n---\n# Returns\n"
    );
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "skills/list");
      const result = body["result"] as { skills?: unknown[] };
      return result.skills?.length === 3 ? true : undefined;
    });

    writeFileSync(
      addedSkillFile,
      "---\nname: returns\ndescription: Updated returns policy\n---\n# Returns\n"
    );
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "skills/list");
      const result = body["result"] as {
        skills?: Array<{ frontmatter?: { description?: string } }>;
      };
      return result.skills?.some(
        (skill) => skill.frontmatter?.description === "Updated returns policy"
      )
        ? true
        : undefined;
    });

    rmSync(addedSkillDir, { recursive: true, force: true });
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "skills/list");
      const result = body["result"] as { skills?: unknown[] };
      return result.skills?.length === 2 ? true : undefined;
    });
  });

  it("watches supporting files in a configured skills directory", async () => {
    const cwd = copyFixture("dev-custom-skills");
    const entry = join(cwd, "src", "index.ts");
    writeFileSync(
      entry,
      readFileSync(entry, "utf8").replace(
        'name: "fixture-basic", version: "1.0.0"',
        'name: "fixture-basic", version: "1.0.0", skills: { directory: "manuals" }'
      )
    );
    const skillDir = join(cwd, "manuals", "refunds");
    mkdirSync(join(skillDir, "references"), { recursive: true });
    writeFileSync(
      join(skillDir, "SKILL.md"),
      "---\nname: refunds\ndescription: Process refunds\n---\n"
    );
    const policy = join(skillDir, "references", "policy.md");
    writeFileSync(policy, "Policy v1\n");

    const dev = await startDev(cwd, await getFreePort(), undefined, false);
    cleanups.push(dev.stop, () => removeDir(cwd));
    expect(
      await mcpRequest(dev.url, "resources/read", {
        uri: "skill://refunds/references/policy.md",
      })
    ).toMatchObject({ result: { contents: [{ text: "Policy v1\n" }] } });

    writeFileSync(policy, "Policy v2 revised\n");
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "resources/read", {
        uri: "skill://refunds/references/policy.md",
      });
      const result = body["result"] as {
        contents?: Array<{ text?: string }>;
      };
      return result.contents?.[0]?.text === "Policy v2 revised\n"
        ? true
        : undefined;
    });
  });

  it("reloads skill files when the configured skills directory overlaps views", async () => {
    const cwd = copyFixture("dev-overlapping-skills-views", "views");
    const entry = join(cwd, "src", "index.ts");
    writeFileSync(
      entry,
      readFileSync(entry, "utf8").replace(
        'name: "fixture-views", version: "1.0.0"',
        'name: "fixture-views", version: "1.0.0", skills: { directory: "views" }'
      )
    );
    const skillDir = join(cwd, "views", "product-search-result");
    writeFileSync(
      join(skillDir, "SKILL.md"),
      "---\nname: product-search-result\ndescription: Product search guidance\n---\n"
    );
    const guide = join(skillDir, "guide.md");
    writeFileSync(guide, "Guidance v1\n");

    const dev = await startDev(cwd, await getFreePort(), undefined, false);
    cleanups.push(dev.stop, () => removeDir(cwd));
    expect(
      await mcpRequest(dev.url, "resources/read", {
        uri: "skill://product-search-result/guide.md",
      })
    ).toMatchObject({ result: { contents: [{ text: "Guidance v1\n" }] } });

    writeFileSync(guide, "Skills Guidance v2\n");
    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "resources/read", {
        uri: "skill://product-search-result/guide.md",
      });
      const result = body["result"] as {
        contents?: Array<{ text?: string }>;
      };
      return result.contents?.[0]?.text === "Skills Guidance v2\n"
        ? true
        : undefined;
    });
  });

  it("mounts the project-local Inspector on the existing dev listener", async () => {
    const cwd = copyFixture("dev-inspector-installed");
    cleanups.push(() => removeDir(cwd));
    installFakeInspector(cwd);

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const origin = dev.url.replace(/\/mcp$/, "");
    const shell = await fetch(`${origin}/mcp/inspector`);
    expect(shell.status).toBe(200);
    expect(await shell.text()).toBe("mounted:/mcp");
    expect(
      await (await fetch(`${origin}/mcp/inspector/config.json`)).json()
    ).toEqual({ autoConnectUrl: `${origin}/mcp`, logPrefix: "[inspector]" });
    expect(dev.logs.some((line) => line.includes("➜ Inspector:"))).toBe(true);
    await mcpRequest(dev.url, "tools/list");
    expect(dev.logs.some((line) => line.includes("[server] tools/list"))).toBe(
      true
    );

    const entry = join(cwd, "src", "index.ts");
    writeFileSync(
      entry,
      readFileSync(entry, "utf8").replace(
        'version: "1.0.0"',
        'version: "1.0.0", basePath: "/api/mcp"'
      )
    );
    await waitFor(async () =>
      (await fetch(`${origin}/api/mcp/inspector`)).status === 200
        ? true
        : undefined
    );
    expect((await fetch(`${origin}/mcp/inspector`)).status).toBe(404);
    expect(
      await (await fetch(`${origin}/api/mcp/inspector/config.json`)).json()
    ).toEqual({
      autoConnectUrl: `${origin}/api/mcp`,
      logPrefix: "[inspector]",
    });
    const html = await (
      await fetch(`${origin}/api/mcp`, { headers: { accept: "text/html" } })
    ).text();
    const link = html
      .match(/id="inspector-link" href="([^"]+)"/)?.[1]
      ?.replaceAll("&amp;", "&");
    expect(link).toBeDefined();
    expect(new URL(link!).pathname).toBe("/api/mcp/inspector");
    expect(new URL(link!).searchParams.get("autoConnect")).toBe(
      `${origin}/api/mcp`
    );
  });

  it("serves the built-in Inspector without a project dependency", async () => {
    const cwd = copyFixture("dev-inspector-missing");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    await waitFor(async () =>
      (await fetch(`${dev.url}/inspector`)).status === 200 ? true : undefined
    );
    expect(await listToolNames(dev.url)).toEqual(["add"]);
    expect(dev.logs.join("\n")).not.toContain(
      "Built-in Inspector is unavailable"
    );
    const html = await (
      await fetch(dev.url, { headers: { accept: "text/html" } })
    ).text();
    const link = html
      .match(/id="inspector-link" href="([^"]+)"/)?.[1]
      ?.replaceAll("&amp;", "&");
    expect(link).toBeDefined();
    const target = new URL(link!);
    expect(target.origin).toBe(new URL(dev.url).origin);
    expect(target.pathname).toBe("/mcp/inspector");
    expect(target.searchParams.get("autoConnect")).toBe(dev.url);
    expect(target.searchParams.get("tab")).toBe("chat");
    const shell = await fetch(target);
    expect(shell.status).toBe(200);
    expect(await shell.text()).toContain("inspector.js");
  });

  it("refuses to start when the project's Inspector has no mountInspector export", async () => {
    const cwd = copyFixture("dev-inspector-incompatible");
    cleanups.push(() => removeDir(cwd));
    installFakeInspector(cwd);
    writeFileSync(
      join(cwd, "node_modules", "@mcp-use", "inspector", "index.js"),
      "export const other = true;\n"
    );

    await expect(runDev({ cwd, port: await getFreePort() })).rejects.toThrow(
      "does not export mountInspector"
    );
  });

  it("supports an intentional headless dev run", async () => {
    const cwd = copyFixture("dev-inspector-disabled");
    cleanups.push(() => removeDir(cwd));
    installFakeInspector(cwd);

    const port = await getFreePort();
    const dev = await startDev(cwd, port, undefined, false);
    cleanups.push(dev.stop);

    expect((await fetch(`${dev.url}/inspector`)).status).toBe(404);
    expect(dev.logs.join("\n")).not.toContain("Inspector is not installed");
    expect(dev.logs.some((line) => line.includes("➜ Inspector:"))).toBe(false);
    const html = await (
      await fetch(dev.url, { headers: { accept: "text/html" } })
    ).text();
    const link = html
      .match(/id="inspector-link" href="([^"]+)"/)?.[1]
      ?.replaceAll("&amp;", "&");
    expect(link).toBeDefined();
    expect(new URL(link!).origin).toBe("https://inspector.manufact.com");
    expect(new URL(link!).searchParams.get("autoConnect")).toBe(dev.url);
  });

  describe("MCP Events dev defaults", () => {
    const keys = ["MCP_USE_EVENTS_INSECURE", "MCP_USE_EVENTS_STATE_DIR"];
    let saved: (string | undefined)[] = [];
    beforeEach(() => {
      saved = keys.map((k) => process.env[k]);
      for (const k of keys) delete process.env[k];
    });
    afterEach(() => {
      keys.forEach((k, i) => {
        if (saved[i] === undefined) delete process.env[k];
        else process.env[k] = saved[i];
      });
    });

    it("allows insecure event callbacks on a loopback listener", async () => {
      const cwd = copyFixture("dev-tools-declaration");
      cleanups.push(() => removeDir(cwd));
      const dev = await startDev(cwd, await getFreePort());
      cleanups.push(dev.stop);

      expect(process.env["MCP_USE_EVENTS_INSECURE"]).toBe("1");
      expect(process.env["MCP_USE_EVENTS_STATE_DIR"]).toBe(
        join(cwd, ".mcp-use", "state", "events")
      );
    });

    it("allows insecure event callbacks on a wildcard listener", async () => {
      const cwd = copyFixture("dev-tools-declaration");
      cleanups.push(() => removeDir(cwd));
      const dev = await startDev(cwd, await getFreePort("0.0.0.0"), "0.0.0.0");
      cleanups.push(dev.stop);

      expect(process.env["MCP_USE_EVENTS_INSECURE"]).toBe("1");
    });

    it("allows insecure event callbacks with --tunnel and warns", async () => {
      const cwd = copyFixture("dev-tools-declaration");
      cleanups.push(() => removeDir(cwd));
      const dev = await startDev(cwd, await getFreePort(), undefined, false, {
        tunnel: true,
      });
      cleanups.push(dev.stop);

      expect(process.env["MCP_USE_EVENTS_INSECURE"]).toBe("1");
      const warning = await waitFor(async () =>
        dev.logs.find((l) => l.includes("MCP_USE_EVENTS_INSECURE=1:"))
      );
      expect(warning).toBe(
        "[mcp-use] MCP_USE_EVENTS_INSECURE=1: anyone with the tunnel URL can " +
          "create MCP Events webhook subscriptions without signing in, " +
          "including to http: and private callback URLs, unless the server " +
          "sets events.allowInsecureCallbacks: false. Set " +
          "MCP_USE_EVENTS_INSECURE=0 in .env to refuse them."
      );
    });

    it("lets the project .env override the events defaults", async () => {
      const cwd = copyFixture("dev-tools-declaration");
      cleanups.push(() => removeDir(cwd));
      writeFileSync(
        join(cwd, ".env"),
        "MCP_USE_EVENTS_INSECURE=0\nMCP_USE_EVENTS_STATE_DIR=/tmp/custom-events\n"
      );
      const dev = await startDev(cwd, await getFreePort());
      cleanups.push(dev.stop);

      expect(process.env["MCP_USE_EVENTS_INSECURE"]).toBe("0");
      expect(process.env["MCP_USE_EVENTS_STATE_DIR"]).toBe("/tmp/custom-events");
    });
  });

  it("creates a missing root mcp-env.d.ts", async () => {
    const cwd = copyFixture("dev-tools-declaration");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    expect(existsSync(join(cwd, "mcp-env.d.ts"))).toBe(true);
    expect(readFileSync(join(cwd, "mcp-env.d.ts"), "utf8")).toContain(
      'tools: typeof import("./src/index.js")'
    );
    expect(readFileSync(join(cwd, "mcp-env.d.ts"), "utf8")).toContain(
      'import "mcp-use/vite-client"'
    );
  });

  it("serves the MCP endpoint and reloads on file change", async () => {
    const cwd = copyFixture("dev");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    expect(dev.url).toBe(`http://localhost:${port}/mcp`);
    expect(await listToolNames(dev.url)).toEqual(["add"]);

    // --- Edit-triggered reload: add a tool, poll until tools/list shows it.
    const entry = join(cwd, "src", "index.ts");
    const source = readFileSync(entry, "utf8");
    writeFileSync(
      entry,
      source.replace(
        "export default server;",
        `server.tool(
  { name: "subtract", description: "Subtract", inputSchema: z.object({ a: z.number(), b: z.number() }) },
  async ({ a, b }) => ({ content: [{ type: "text", text: String(a - b) }] })
);
export default server;`
      )
    );
    await waitFor(async () =>
      (await listToolNames(dev.url)).includes("subtract") ? true : undefined
    );
    expect(await listToolNames(dev.url)).toEqual(["add", "subtract"]);

    // --- A broken save keeps the previous handler alive (never crashes).
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => errorSpy.mockRestore());
    writeFileSync(entry, "this is not valid typescript {{{\n");
    await waitFor(async () =>
      errorSpy.mock.calls.some((call) =>
        String(call[0]).includes("reload failed")
      )
        ? true
        : undefined
    );
    expect(await listToolNames(dev.url)).toEqual(["add", "subtract"]);
  });

  it("runs a tool-only server without a views directory", async () => {
    const cwd = copyFixture("dev-zero-views-missing");
    cleanups.push(() => removeDir(cwd));

    const dev = await startDev(cwd, await getFreePort(), undefined, false);
    cleanups.push(dev.stop);
    expect(await listToolNames(dev.url)).toEqual(["add"]);
    expect(dev.logs).toContain("[mcp-use] views directory not configured.");
    expect(dev.logs.join("\n")).not.toContain("no views were primed");
  });

  it.each([
    ["an empty views directory", false],
    ["a view directory without a React component", true],
  ])("runs a tool-only server with %s", async (_label, nestedDirectory) => {
    const cwd = copyFixture(`dev-zero-views-${String(nestedDirectory)}`);
    cleanups.push(() => removeDir(cwd));
    const viewsDir = nestedDirectory
      ? join(cwd, "views", "unfinished")
      : join(cwd, "views");
    mkdirSync(viewsDir, { recursive: true });

    const dev = await startDev(cwd, await getFreePort(), undefined, false);
    cleanups.push(dev.stop);
    expect(await listToolNames(dev.url)).toEqual(["add"]);
    expect(dev.logs).not.toContain("[mcp-use] views directory not configured.");
    expect(dev.logs.join("\n")).not.toContain("no views were primed");
  });

  it("fails precisely when a tool binds a view and no view component exists", async () => {
    const cwd = copyFixture("dev-zero-views-bound");
    cleanups.push(() => removeDir(cwd));
    mkdirSync(join(cwd, "views", "unfinished"), { recursive: true });
    bindBasicToolToView(cwd, "does-not-exist");

    await expect(runDev({ cwd, port: await getFreePort() })).rejects.toThrow(
      'Tool "add" is bound to view "does-not-exist" which is not in the primed views registry.'
    );
  });

  it("notifies connected clients after server catalog reloads", async () => {
    const cwd = copyFixture("dev-list-changed");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const changes = { tools: 0, prompts: 0, resources: 0 };
    const catalogs: {
      tools: { name: string; description?: string | undefined }[];
      prompts: { name: string }[];
      resources: { name: string }[];
    } = { tools: [], prompts: [], resources: [] };
    const errors: Error[] = [];
    const client = new Client(
      { name: "dev-list-changed-test", version: "1.0.0" },
      {
        versionNegotiation: { mode: { pin: "2026-07-28" } },
        listChanged: {
          tools: {
            autoRefresh: true,
            debounceMs: 0,
            onChanged: (error, tools) => {
              if (error !== null) errors.push(error);
              changes.tools += 1;
              catalogs.tools = tools ?? [];
            },
          },
          prompts: {
            autoRefresh: true,
            debounceMs: 0,
            onChanged: (error, prompts) => {
              if (error !== null) errors.push(error);
              changes.prompts += 1;
              catalogs.prompts = prompts ?? [];
            },
          },
          resources: {
            autoRefresh: true,
            debounceMs: 0,
            onChanged: (error, resources) => {
              if (error !== null) errors.push(error);
              changes.resources += 1;
              catalogs.resources = resources ?? [];
            },
          },
        },
      }
    );
    await client.connect(new StreamableHTTPClientTransport(new URL(dev.url)));
    cleanups.push(() => client.close());
    await Promise.all([
      client.listTools(),
      client.listPrompts(),
      client.listResources(),
    ]);

    const entry = join(cwd, "src", "index.ts");
    const source = readFileSync(entry, "utf8");
    const withCatalog = source
      .replace("Add two numbers", "Add numbers after reload")
      .replace(
        "export default server;",
        `server.tool(
  { name: "subtract", description: "Subtract two numbers", inputSchema: z.object({ a: z.number(), b: z.number() }) },
  async ({ a, b }) => ({ content: [{ type: "text", text: String(a - b) }] })
);
server.prompt(
  { name: "hello", description: "Say hello" },
  async () => ({ messages: [{ role: "user", content: { type: "text", text: "Hello" } }] })
);
server.resource(
  { name: "status", uri: "status://dev" },
  async (uri) => ({ contents: [{ uri: uri.href, text: "ok" }] })
);
export default server;`
      );
    writeFileSync(entry, withCatalog);

    await waitFor(async () =>
      changes.tools > 0 && changes.prompts > 0 && changes.resources > 0
        ? true
        : undefined
    );
    expect(errors).toEqual([]);
    expect(catalogs.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "add",
          description: "Add numbers after reload",
        }),
        expect.objectContaining({ name: "subtract" }),
      ])
    );
    expect(catalogs.prompts.map((prompt) => prompt.name)).toContain("hello");
    expect(catalogs.resources.map((resource) => resource.name)).toContain(
      "status"
    );

    const firstToolChange = changes.tools;
    writeFileSync(
      entry,
      withCatalog.replace(
        /server\.tool\(\n {2}\{ name: "subtract"[\s\S]*?\n\);\nserver\.prompt\(/,
        "server.prompt("
      )
    );
    await waitFor(async () =>
      changes.tools > firstToolChange &&
      !catalogs.tools.some((tool) => tool.name === "subtract")
        ? true
        : undefined
    );
  });

  it("probes upward when the requested port is taken", async () => {
    const cwd = copyFixture("dev-port");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const blocker = await occupyPort(port);
    cleanups.push(() => new Promise<void>((r) => blocker.close(() => r())));

    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const boundPort = Number(new URL(dev.url).port);
    expect(boundPort).toBeGreaterThan(port);
    expect(await listToolNames(dev.url)).toEqual(["add"]);
  });

  it("probes upward when a wildcard listener already owns the port on loopback", async () => {
    const cwd = copyFixture("dev-port-wildcard");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const blocker = await occupyPort(port, "::");
    cleanups.push(() => new Promise<void>((r) => blocker.close(() => r())));

    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const boundPort = Number(new URL(dev.url).port);
    expect(boundPort).toBeGreaterThan(port);
    expect(await listToolNames(dev.url)).toEqual(["add"]);
  });

  it("uses the actual local listener origin for OAuth entries", async () => {
    delete process.env["MCP_URL"];
    const cwd = copyFixture("dev-oauth");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd, "/api/mcp");

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const metadata = await fetch(
      `http://localhost:${port}/.well-known/oauth-protected-resource/api/mcp`
    );
    expect(metadata.status).toBe(200);
    expect(((await metadata.json()) as { resource: string }).resource).toBe(
      `http://localhost:${port}/api/mcp`
    );
    expect(process.env["MCP_URL"]).toBeUndefined();
    expect(process.env["PORT"]).toBe(String(port));
  });

  it("uses the probed local port as the OAuth resource", async () => {
    delete process.env["MCP_URL"];
    const cwd = copyFixture("dev-oauth-port");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd);

    const requestedPort = await getFreePort();
    const blocker = await occupyPort(requestedPort);
    cleanups.push(
      () => new Promise<void>((resolve) => blocker.close(() => resolve()))
    );

    const dev = await startDev(cwd, requestedPort);
    cleanups.push(dev.stop);
    const actualPort = Number(new URL(dev.url).port);

    expect(actualPort).toBeGreaterThan(requestedPort);
    const metadata = await fetch(
      `http://localhost:${actualPort}/.well-known/oauth-protected-resource/mcp`
    );
    expect(((await metadata.json()) as { resource: string }).resource).toBe(
      `http://localhost:${actualPort}/mcp`
    );
    expect(process.env["MCP_URL"]).toBeUndefined();
  });

  it("preserves an explicit MCP_URL for OAuth entries", async () => {
    process.env["MCP_URL"] = "https://configured.example.test";
    const cwd = copyFixture("dev-oauth-explicit-resource");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd);

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const metadata = await fetch(
      `http://localhost:${port}/.well-known/oauth-protected-resource/mcp`
    );
    expect(((await metadata.json()) as { resource: string }).resource).toBe(
      "https://configured.example.test/mcp"
    );
    expect(process.env["MCP_URL"]).toBe("https://configured.example.test");
  });

  it("does not leak a synthetic MCP_URL when startup fails", async () => {
    delete process.env["MCP_URL"];
    const cwd = copyFixture("dev-oauth-startup-failure");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd);
    writeFileSync(
      join(cwd, "src", "index.ts"),
      `${readFileSync(join(cwd, "src", "index.ts"), "utf8")}
throw new Error("startup failure after MCPServer construction");
`
    );

    await expect(runDev({ cwd, port: await getFreePort() })).rejects.toThrow(
      "startup failure after MCPServer construction"
    );
    expect(process.env["MCP_URL"]).toBeUndefined();
  });

  it("does not reuse a prior run's local OAuth identity", async () => {
    delete process.env["MCP_URL"];
    const cwd = copyFixture("dev-oauth-sequential-runs");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd);

    const firstPort = await getFreePort();
    const first = await startDev(cwd, firstPort);
    const firstMetadata = await fetch(
      `http://localhost:${firstPort}/.well-known/oauth-protected-resource/mcp`
    );
    expect(
      ((await firstMetadata.json()) as { resource: string }).resource
    ).toBe(`http://localhost:${firstPort}/mcp`);
    await first.stop();
    expect(process.env["MCP_URL"]).toBeUndefined();

    const secondPort = await getFreePort();
    const second = await startDev(cwd, secondPort);
    cleanups.push(second.stop);
    const secondMetadata = await fetch(
      `http://localhost:${secondPort}/.well-known/oauth-protected-resource/mcp`
    );
    expect(
      ((await secondMetadata.json()) as { resource: string }).resource
    ).toBe(`http://localhost:${secondPort}/mcp`);
    expect(process.env["MCP_URL"]).toBeUndefined();
  });

  it("uses the same canonical local resource after reload", async () => {
    delete process.env["MCP_URL"];
    const cwd = copyFixture("dev-oauth-reload");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd, "/api/mcp");

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);
    const entry = join(cwd, "src", "index.ts");
    writeFileSync(entry, `${readFileSync(entry, "utf8")}\n// reload\n`);
    await waitFor(async () =>
      dev.logs.includes("[mcp-use] reloaded server entry") ? true : undefined
    );

    const metadata = await fetch(
      `http://localhost:${port}/.well-known/oauth-protected-resource/api/mcp`
    );
    expect(((await metadata.json()) as { resource: string }).resource).toBe(
      `http://localhost:${port}/api/mcp`
    );
    expect(process.env["MCP_URL"]).toBeUndefined();
  });

  it("does not configure OAuth from a public listener or request Host", async () => {
    delete process.env["MCP_URL"];
    const cwd = copyFixture("dev-oauth-public");
    cleanups.push(() => removeDir(cwd));
    writeOAuthEntry(cwd);

    await expect(
      runDev({ cwd, port: await getFreePort("0.0.0.0"), host: "0.0.0.0" })
    ).rejects.toThrow("OAuth requires an explicit resource or MCP_URL");
    expect(process.env["MCP_URL"]).toBeUndefined();
  });

  it("rejects an entry without a default MCPServer export", async () => {
    const cwd = copyFixture("dev-bad");
    cleanups.push(() => removeDir(cwd));
    writeFileSync(join(cwd, "src", "index.ts"), "export const nope = 1;\n");

    const port = await getFreePort();
    await expect(runDev({ cwd, port })).rejects.toThrow(
      /export default server/
    );
  });

  // DNS-rebinding protection: the dev listener validates Host on localhost
  // binds before any routing. Origin is not validated unless the server sets
  // allowedOrigins.
  // Raw node:http requests because fetch() sanitizes Host/Origin headers.
  it("rejects non-localhost Host but accepts foreign Origin (DNS rebinding)", async () => {
    const cwd = copyFixture("dev-rebind");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    // MCP endpoint: rebound Host is rejected; foreign Origin is allowed.
    expect(await rawStatus(dev.url, { host: "evil.example.com" })).toBe(403);
    expect(
      await rawStatus(dev.url, { origin: "https://inspector.manufact.com" })
    ).not.toBe(403);
    expect(
      await rawStatus(dev.url, { origin: `http://localhost:${port}` })
    ).not.toBe(403);

    // Dev API routes sit in front of the MCP handler and must be covered by
    // the same Host check (starting a tunnel would expose the server publicly).
    const infoUrl = `${dev.url}/inspector/api/dev/info`;
    expect(await rawStatus(infoUrl, { host: "evil.example.com" }, "GET")).toBe(
      403
    );
    expect(await rawStatus(infoUrl, {}, "GET")).toBe(200);

    // Sandboxed view frames (Origin: null) may call the MCP endpoint, but not
    // the Inspector API.
    expect(await rawStatus(infoUrl, { origin: "null" }, "GET")).toBe(403);
    expect(await rawStatus(dev.url, { origin: "null" })).not.toBe(403);
  });

  // Inspector API routes (MCP/OAuth proxy, tunnel control) answer only the
  // Inspector page on this listener's own origin, whatever Inspector version
  // the project has installed.
  it("rejects cross-origin browser requests to Inspector API routes", async () => {
    const cwd = copyFixture("dev-inspector-installed");
    cleanups.push(() => removeDir(cwd));
    installFakeInspector(cwd);

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const origin = dev.url.replace(/\/mcp$/, "");
    const proxyUrl = `${origin}/mcp/inspector/api/proxy`;
    const startTunnelUrl = `${origin}/mcp/inspector/api/dev/start-tunnel`;
    const hookUrl = `${origin}/mcp/inspector/api/events/hooks/inbox-1`;

    expect(
      await rawStatus(proxyUrl, { origin: "https://attacker.example" })
    ).toBe(403);
    expect(
      await rawStatus(proxyUrl, { origin: `http://localhost:${port + 1}` })
    ).toBe(403);
    expect(
      await rawStatus(proxyUrl, { origin: `https://localhost:${port}` })
    ).toBe(403);
    expect(await rawStatus(proxyUrl, { "sec-fetch-site": "cross-site" })).toBe(
      403
    );
    expect(
      await rawStatus(startTunnelUrl, { origin: "https://attacker.example" })
    ).toBe(403);

    // The same requests from the Inspector's own page reach the handlers.
    expect(
      await rawStatus(proxyUrl, { origin: `http://localhost:${port}` })
    ).toBe(200);
    expect(await rawStatus(proxyUrl, { "sec-fetch-site": "same-origin" })).toBe(
      200
    );
    // Behind a port forwarder (e.g. Codespaces) the page origin is the
    // forwarded host, while Host stays localhost.
    expect(
      await rawStatus(proxyUrl, {
        origin: "https://box-3000.forward.example",
        "x-forwarded-host": "box-3000.forward.example",
        "x-forwarded-proto": "https",
      })
    ).toBe(200);
    // Webhook deliveries come from servers, not browsers.
    expect(
      await rawStatus(hookUrl, { origin: "https://attacker.example" })
    ).toBe(200);
  });

  it("keeps the loopback-capable Inspector off the public tunnel host", async () => {
    const cwd = copyFixture("dev-inspector-tunnel-policy");
    cleanups.push(() => removeDir(cwd));
    installFakeInspector(cwd);

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const startTunnel = await fetch(
      `${dev.url}/inspector/api/dev/start-tunnel`,
      { method: "POST" }
    );
    expect(startTunnel.status).toBe(200);
    const tunnelHost = "fake.local.mcp-use.run";
    expect(await rawStatus(dev.url, { host: tunnelHost })).toBe(200);
    expect(
      await rawStatus(`${dev.url}/inspector`, { host: tunnelHost }, "GET")
    ).toBe(404);
  });
});

/** Issue a raw request with unsanitized headers; resolves with the status. */
async function rawStatus(
  target: string,
  headers: Record<string, string>,
  method: "POST" | "GET" = "POST"
): Promise<number> {
  const { request } = await import("node:http");
  const body =
    method === "POST"
      ? JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
          params: {},
        })
      : undefined;
  return new Promise((resolve, reject) => {
    const req = request(
      target,
      {
        method,
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(body !== undefined && {
            "content-length": Buffer.byteLength(body),
          }),
          ...headers,
        },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode ?? 0));
      }
    );
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** Issue a raw GET with an explicit Host header and return its body. */
async function rawGetBody(
  target: string,
  headers: Record<string, string>
): Promise<string> {
  const { request } = await import("node:http");
  return new Promise((resolve, reject) => {
    const req = request(target, { method: "GET", headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    });
    req.on("error", reject);
    req.end();
  });
}

describe("runDev (views)", () => {
  it.each([
    { reserved: "inspector", encodedReserved: "%69nspector", basePath: "/mcp" },
    { reserved: "_mcp-use", encodedReserved: "%5fmcp-use", basePath: "/mcp" },
    { reserved: "_mcp-use", encodedReserved: "%5fmcp-use", basePath: "/" },
  ])(
    "keeps raw and encoded $reserved URLs out of Vite with base $basePath",
    async ({ reserved, encodedReserved, basePath }) => {
      const cwd = copyFixture("dev-encoded-reserved", "views");
      cleanups.push(() => removeDir(cwd));
      const viewsDir = basePath === "/" ? "_mcp-use" : "mcp";
      renameSync(join(cwd, "views"), join(cwd, viewsDir));
      const entry = join(cwd, "src/index.ts");
      writeFileSync(
        entry,
        readFileSync(entry, "utf8").replace(
          'name: "fixture-views",',
          `name: "fixture-views", basePath: ${JSON.stringify(basePath)},`
        )
      );
      const basePrefix = basePath === "/" ? "" : basePath;
      const reservedDir = join(cwd, basePrefix, reserved);
      mkdirSync(reservedDir, { recursive: true });
      writeFileSync(
        join(reservedDir, "routing-probe.ts"),
        'export const value = "reserved source";'
      );
      const dev = await startDev(cwd, await getFreePort(), undefined, false, {
        viewsDir,
      });
      cleanups.push(dev.stop);
      const base = new URL(dev.url).origin;
      const view = await fetch(
        `${base}${basePath === "/" ? "/@vite/client" : "/mcp/product-search-result/view.tsx"}`
      );
      expect(view.status).toBe(200);
      await view.text();

      for (const prefix of [
        `${basePrefix}/${reserved}`,
        `${basePrefix}/${encodedReserved}`,
        ...(basePath === "/mcp" ? [`/%6dcp/${reserved}`] : []),
      ]) {
        const response = await fetch(`${base}${prefix}/routing-probe.ts`);
        expect(response.status, prefix).toBe(404);
        await response.text();
      }
    }
  );

  it.each(
    [
      { label: "default views", viewsDir: "views", directories: {} },
      {
        label: "custom viewsDir",
        viewsDir: "src/views",
        directories: { viewsDir: "src/views" },
      },
      {
        label: "custom mcpDir",
        viewsDir: "src/mcp/views",
        directories: { mcpDir: "src/mcp" },
      },
      {
        label: "encoded viewsDir",
        viewsDir: "src/my views café %",
        directories: { viewsDir: "src/my views café %" },
      },
      {
        label: "encoded shared import",
        viewsDir: "src/views",
        directories: { viewsDir: "src/views" },
        sharedFileName: "shared greeting café %.ts",
      },
      {
        label: "root viewsDir",
        viewsDir: ".",
        directories: { viewsDir: "." },
      },
    ].flatMap((configuration) =>
      [false, true].map((landing) => ({ ...configuration, landing }))
    )
  )(
    "serves shared imports with $label and landing=$landing",
    async ({
      viewsDir,
      directories,
      landing,
      sharedFileName = "shared.ts",
    }) => {
      const cwd = copyFixture("dev-shared-import", "views");
      cleanups.push(() => removeDir(cwd));
      const sourceRoot = join(cwd, directories.mcpDir ?? ".");
      if (directories.mcpDir !== undefined) {
        mkdirSync(sourceRoot, { recursive: true });
        renameSync(join(cwd, "src/index.ts"), join(sourceRoot, "index.ts"));
      }
      if (viewsDir === ".") {
        for (const name of ["product-search-result", "orphan-preview"]) {
          renameSync(join(cwd, "views", name), join(cwd, name));
        }
        rmSync(join(cwd, "views"), { recursive: true });
      } else if (viewsDir !== "views") {
        renameSync(join(cwd, "views"), join(cwd, viewsDir));
      }
      const sharedPath = join(cwd, "src", sharedFileName);
      writeFileSync(sharedPath, 'export const greeting = "shared greeting";');
      writeFileSync(
        join(cwd, "unreferenced.ts"),
        'export const value = "private";'
      );
      const viewDir = join(cwd, viewsDir, "product-search-result");
      const sharedImport = relative(viewDir, sharedPath).split("\\").join("/");
      writeFileSync(
        join(viewDir, "view.tsx"),
        `import { greeting } from ${JSON.stringify(sharedImport)};
         export default function View() { return <main>{greeting}</main>; }`
      );
      if (landing) {
        writeFileSync(
          join(sourceRoot, "landing.tsx"),
          "export default function Landing() { return <main>Landing</main>; }"
        );
      }
      if (viewsDir === ".") {
        writeFileSync(
          join(cwd, "vite.config.ts"),
          `export default { plugins: [{
            name: "observe-vite-routing",
            configureServer(server) {
              server.middlewares.use((_req, res, next) => {
                res.setHeader("x-vite-module", "true");
                next();
              });
            },
          }] };`
        );
      }

      const dev = await startDev(
        cwd,
        await getFreePort(),
        undefined,
        false,
        directories
      );
      cleanups.push(dev.stop);
      const base = new URL(dev.url).origin;
      // A root views directory must not send unrelated requests through Vite.
      const unreferenced = await fetch(`${base}/unreferenced.ts`);
      expect(unreferenced.status).toBe(404);
      expect(unreferenced.headers.get("x-vite-module")).toBeNull();
      await unreferenced.text();
      const malformed = await fetch(`${base}/src/bad%ZZ.ts`);
      expect(malformed.status).toBe(404);
      await malformed.text();
      // Match browser dependency discovery: virtual entry -> view -> shared.
      const virtual = await fetch(
        `${base}/@id/__x00__virtual:mcp-use/views/product-search-result`
      );
      expect(virtual.status).toBe(200);
      await virtual.text();
      const view = await fetch(
        `${base}${encodeURI(`/${viewsDir}/product-search-result/view.tsx`)}`
      );
      expect(view.status).toBe(200);
      if (viewsDir === ".") {
        expect(view.headers.get("x-vite-module")).toBe("true");
      }
      expect(await view.text()).toMatch(/from ["']\/src\/shared/);
      const shared = await fetch(
        `${base}${encodeURI(`/src/${sharedFileName}`)}`
      );
      expect(shared.status).toBe(200);
      expect(await shared.text()).toContain("shared greeting");

      const missingModule = await fetch(`${base}/src/not-a-module.ts`);
      expect(missingModule.status).toBe(404);
      await missingModule.text();
      expect(await listToolNames(dev.url)).toContain("search-products");
      const info = await fetch(`${base}/mcp/inspector/api/dev/info`);
      expect(info.status).toBe(200);
      expect(await info.json()).toMatchObject({ fromCli: true });
    }
  );

  it("serves Vite modules through a public sandbox hostname", async () => {
    process.env["MCP_URL"] = "https://sandbox.example.com/mcp";
    const cwd = copyFixture("dev-views", "views");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort("0.0.0.0");
    const dev = await startDev(cwd, port, "0.0.0.0");
    cleanups.push(dev.stop);
    const base = `http://127.0.0.1:${port}`;
    const moduleUrl = `${base}/@vite/client`;

    expect(
      await rawStatus(
        moduleUrl,
        {
          host: "sandbox.example.com",
          origin: "https://host.example.com",
        },
        "GET"
      )
    ).toBe(200);

    const response = await fetch(moduleUrl, {
      headers: { origin: "https://host.example.com" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const viteClient = await response.text();
    expect(viteClient).toContain("sandbox.example.com");
    expect(viteClient).toContain('const socketProtocol = "wss"');
    expect(viteClient).toContain("const hmrPort = 443");
  });

  it("loads view modules from the dev server when .env sets MCP_ASSETS_URL", async () => {
    const originalAssetsUrl = process.env["MCP_ASSETS_URL"];
    delete process.env["MCP_ASSETS_URL"];
    cleanups.push(() => {
      if (originalAssetsUrl === undefined) {
        delete process.env["MCP_ASSETS_URL"];
      } else {
        process.env["MCP_ASSETS_URL"] = originalAssetsUrl;
      }
    });
    const cwd = copyFixture("dev-assets-url-env", "views");
    cleanups.push(() => removeDir(cwd));
    // A production CDN prefix in `.env`, as the CSP guide shows it.
    writeFileSync(
      join(cwd, ".env"),
      "MCP_ASSETS_URL=https://cdn.example.com/widgets\n"
    );

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);
    expect(process.env["MCP_ASSETS_URL"]).toBe(
      "https://cdn.example.com/widgets"
    );
    const notice = dev.logs.find((line) => line.includes("MCP_ASSETS_URL"));
    expect(notice).toContain("mcp-use build && mcp-use start");
    expect(notice).toContain("https://cdn.example.com/widgets");
    const base = dev.url.replace(/\/mcp$/, "");

    const readBody = await mcpRequest(
      dev.url,
      "resources/read",
      { uri: "ui://views/product-search-result.html" },
      { ui: true }
    );
    const content = (
      readBody["result"] as {
        contents: {
          text: string;
          _meta: { ui: { csp: { resourceDomains: string[] } } };
        }[];
      }
    ).contents[0]!;
    const scripts = [
      ...content.text.matchAll(/<script[^>]+src="([^"]+)"/g),
    ].map((match) => match[1]!);
    expect(scripts).toContain(`${base}/@vite/client`);
    expect(scripts).toContain(
      `${base}/@id/__x00__virtual:mcp-use/views/product-search-result`
    );
    for (const src of scripts) {
      expect((await fetch(src)).status).toBe(200);
    }
    expect(content.text).toContain(`"/":"${base}/"`);
    expect(content._meta.ui.csp.resourceDomains).toContain(base);
    expect(content._meta.ui.csp.resourceDomains).not.toContain(
      "https://cdn.example.com"
    );
  }, 30_000);

  it("prints no MCP_ASSETS_URL notice when the value isn't a URL", async () => {
    const originalAssetsUrl = process.env["MCP_ASSETS_URL"];
    delete process.env["MCP_ASSETS_URL"];
    cleanups.push(() => {
      if (originalAssetsUrl === undefined) {
        delete process.env["MCP_ASSETS_URL"];
      } else {
        process.env["MCP_ASSETS_URL"] = originalAssetsUrl;
      }
    });
    const cwd = copyFixture("dev-assets-url-invalid", "views");
    cleanups.push(() => removeDir(cwd));
    writeFileSync(join(cwd, ".env"), "MCP_ASSETS_URL=not-a-url\n");

    const dev = await startDev(cwd, await getFreePort());
    cleanups.push(dev.stop);
    expect(process.env["MCP_ASSETS_URL"]).toBe("not-a-url");
    expect(dev.logs.some((line) => line.includes("MCP_ASSETS_URL"))).toBe(
      false
    );
  }, 30_000);

  it("shuts down with active MCP subscriptions and HMR WebSockets", async () => {
    const cwd = copyFixture("dev-active-connections-shutdown", "views");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const client = new Client(
      { name: "dev-shutdown-test", version: "1.0.0" },
      {
        versionNegotiation: { mode: { pin: "2026-07-28" } },
        listChanged: {
          tools: {
            autoRefresh: true,
            debounceMs: 0,
            onChanged: () => {},
          },
        },
      }
    );
    await client.connect(new StreamableHTTPClientTransport(new URL(dev.url)));
    cleanups.push(() => client.close().catch(() => {}));
    await waitFor(async () =>
      dev.logs.some((line) => line.includes("subscriptions/listen"))
        ? true
        : undefined
    );

    const ws = new WebSocket(`ws://127.0.0.1:${port}/`, "vite-hmr");
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener(
        "error",
        () => reject(new Error("HMR websocket failed to connect")),
        { once: true }
      );
    });
    cleanups.push(() => ws.close());
    const wsClosed = new Promise<void>((resolve) => {
      ws.addEventListener("close", () => resolve(), { once: true });
    });

    const shutdown = await Promise.race([
      dev.stop().then(() => "stopped" as const),
      new Promise<"timed-out">((resolve) => {
        setTimeout(() => resolve("timed-out"), 5_000);
      }),
    ]);

    expect(shutdown).toBe("stopped");
    await expect(wsClosed).resolves.toBeUndefined();

    const rebound = await occupyPort(port);
    await new Promise<void>((resolve) => rebound.close(() => resolve()));
  }, 30_000);

  it("serves view documents, virtual entries, and reloads on view add", async () => {
    const cwd = copyFixture("dev-views", "views");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);

    const base = dev.url.replace(/\/mcp$/, "");

    const readBody = await mcpRequest(
      dev.url,
      "resources/read",
      {
        uri: "ui://views/product-search-result.html",
      },
      { ui: true }
    );
    const docHtml = (readBody["result"] as { contents: { text: string }[] })
      .contents[0]!.text;
    expect(docHtml).toContain('id="root"');
    expect(docHtml).toContain("/@vite/client");
    expect(
      (readBody["result"] as { contents: { _meta: Record<string, unknown> }[] })
        .contents[0]?._meta["openai/ui"]
    ).toEqual({
      availableDisplayModes: ["inline", "fullscreen"],
      preferredDisplayMode: "fullscreen",
    });
    expect(docHtml).toMatch(/virtual:mcp-use\/views\/product-search-result/);

    const virtualMatch =
      /src="([^"]+virtual:mcp-use\/views\/product-search-result[^"]*)"/.exec(
        docHtml
      );
    expect(virtualMatch).not.toBeNull();
    const virtualUrl = new URL(virtualMatch![1]!, base).href;
    const virtualResponse = await fetch(virtualUrl);
    expect(virtualResponse.status).toBe(200);
    const virtualJs = await virtualResponse.text();
    expect(virtualJs).toMatch(/bootstrapView/);
    expect(virtualJs).toContain("import * as viewModule from");
    expect(virtualJs).toContain("bootstrapView(viewModule)");

    // The tunnel hostname becomes known after Vite starts. The framework's
    // dynamic Host validator authorizes it, then presents it to Vite as the
    // already-allowed localhost host so module requests are not blocked by
    // Vite's static allowlist.
    tunnelState.url = "https://fake.local.mcp-use.run";
    const tunnelViteClient = await rawGetBody(`${base}/@vite/client`, {
      host: "fake.local.mcp-use.run",
      origin: "null",
    });
    expect(tunnelViteClient).toContain("createHotContext");
    expect(tunnelViteClient).toContain("updateStyle");
    expect(tunnelViteClient).toContain("new WebSocket");
    tunnelState.url = null;

    // Vite module CORS:
    // without a tunnel, a validated loopback Origin is reflected exactly
    // (with Vary: Origin) so a local MCP host can load the module graph…
    const loopbackOrigin = "http://localhost:6274";
    const loopbackResponse = await fetch(virtualUrl, {
      headers: { origin: loopbackOrigin },
    });
    expect(loopbackResponse.status).toBe(200);
    expect(loopbackResponse.headers.get("access-control-allow-origin")).toBe(
      loopbackOrigin
    );
    expect(loopbackResponse.headers.get("vary")).toMatch(/Origin/i);

    // …while foreign and missing Origin get no ACAO…
    const foreignResponse = await fetch(virtualUrl, {
      headers: { origin: "https://host.example" },
    });
    expect(foreignResponse.status).toBe(200);
    expect(
      foreignResponse.headers.get("access-control-allow-origin")
    ).toBeNull();

    // …opaque sandbox iframes (`Origin: null`) get `null` so dev widgets load.
    const nullOriginResponse = await fetch(virtualUrl, {
      headers: { origin: "null" },
    });
    expect(nullOriginResponse.status).toBe(200);
    expect(nullOriginResponse.headers.get("access-control-allow-origin")).toBe(
      "null"
    );

    const noOriginResponse = await fetch(virtualUrl);
    expect(noOriginResponse.status).toBe(200);
    expect(
      noOriginResponse.headers.get("access-control-allow-origin")
    ).toBeNull();

    // …and `*` while a tunnel is active, since hosts rendering through it
    // fetch modules in CORS mode from their own (or opaque) origins.
    tunnelState.url = "https://fake.local.mcp-use.run";
    const tunneledResponse = await fetch(virtualUrl, {
      headers: { origin: "https://host.example" },
    });
    expect(tunneledResponse.status).toBe(200);
    expect(tunneledResponse.headers.get("access-control-allow-origin")).toBe(
      "*"
    );

    const viewModuleResponse = await fetch(
      `${base}/views/product-search-result/view.tsx`
    );
    expect(viewModuleResponse.status).toBe(200);

    const assetImportResponse = await fetch(
      `${base}/views/product-search-result/badge.png?import`
    );
    expect(assetImportResponse.status).toBe(200);
    const assetImportJs = await assetImportResponse.text();
    // Vite `server.origin` is the browsable origin: `localhost`, not the
    // 127.0.0.1 bind address.
    expect(assetImportJs).toMatch(
      new RegExp(
        `http://localhost:${port}/views/product-search-result/badge\\.png`
      )
    );

    const publicResponse = await fetch(`${base}/mcp/_mcp-use/public/test.txt`);
    expect(publicResponse.status).toBe(200);
    expect(publicResponse.headers.get("cache-control")).toBe(
      "public, max-age=0, must-revalidate"
    );
    expect(await publicResponse.text()).toBe(
      readFileSync(join(cwd, "public", "test.txt"), "utf8")
    );

    const docConfigMatch =
      /__mcpUseViewConfig=\{[^}]*"publicBase":"([^"]+)"/.exec(docHtml);
    expect(docConfigMatch).not.toBeNull();
    expect(docConfigMatch![1]).toBe(
      `http://localhost:${port}/mcp/_mcp-use/public/`
    );

    const toolsBody = await mcpRequest(dev.url, "tools/list", {}, { ui: true });
    const searchTool = (
      toolsBody["result"] as {
        tools: { name: string; _meta?: Record<string, unknown> }[];
      }
    ).tools.find((t) => t.name === "search-products");
    expect(searchTool?._meta?.["ui"]).toMatchObject({
      resourceUri: "ui://views/product-search-result.html",
    });

    const resourcesBody = await mcpRequest(
      dev.url,
      "resources/list",
      {},
      { ui: true }
    );
    const viewResource = (
      resourcesBody["result"] as {
        resources: {
          uri: string;
          _meta?: Record<string, unknown>;
        }[];
      }
    ).resources.find((r) => r.uri === "ui://views/product-search-result.html");
    const connectDomains = (
      viewResource?._meta?.["ui"] as
        | { csp?: { connectDomains?: string[] } }
        | undefined
    )?.csp?.connectDomains;
    expect(connectDomains).toEqual(
      expect.arrayContaining([`ws://localhost:${port}`])
    );

    mkdirSync(join(cwd, "views", "extra-view"), { recursive: true });
    writeFileSync(
      join(cwd, "views", "extra-view", "view.tsx"),
      `export default function Extra() { return <div>extra</div>; }\n`
    );

    await waitFor(async () => {
      const list = await mcpRequest(
        dev.url,
        "resources/list",
        {},
        { ui: true }
      );
      const uris = (
        list["result"] as { resources: { uri: string }[] }
      ).resources.map((r) => r.uri);
      return uris.includes("ui://views/extra-view.html") ? true : undefined;
    });
  }, 60_000);

  it("reconciles adjacent server and view events as one project generation", async () => {
    const cwd = copyFixture("dev-view-bind-before-add", "views");
    cleanups.push(() => removeDir(cwd));

    const dev = await startDev(cwd, await getFreePort());
    cleanups.push(dev.stop);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => errorSpy.mockRestore());

    const entry = join(cwd, "src", "index.ts");
    const source = readFileSync(entry, "utf8");
    writeFileSync(
      entry,
      source.replace('name: "product-search-result"', 'name: "late-view"')
    );

    // Editors emit separate watcher events for a multi-file save. The entry
    // and view manifest must be reconciled as one immutable generation.
    mkdirSync(join(cwd, "views", "late-view"), { recursive: true });
    writeFileSync(
      join(cwd, "views", "late-view", "view.tsx"),
      `export default function LateView() { return <div>late</div>; }\n`
    );

    await waitFor(async () => {
      const list = await mcpRequest(
        dev.url,
        "resources/list",
        {},
        { ui: true }
      );
      const uris = (
        list["result"] as { resources: { uri: string }[] }
      ).resources.map((resource) => resource.uri);
      return uris.includes("ui://views/late-view.html") ? true : undefined;
    });

    const tools = await mcpRequest(dev.url, "tools/list", {}, { ui: true });
    const searchTool = (
      tools["result"] as {
        tools: { name: string; _meta?: Record<string, unknown> }[];
      }
    ).tools.find((tool) => tool.name === "search-products");
    expect(searchTool?._meta?.["ui"]).toMatchObject({
      resourceUri: "ui://views/late-view.html",
    });
    expect(
      errorSpy.mock.calls.some((call) =>
        String(call[0]).includes("reload failed")
      )
    ).toBe(false);
  }, 60_000);

  it("reports a missing view in the latest settled generation and keeps the previous handler", async () => {
    const cwd = copyFixture("dev-view-missing-after-reload", "views");
    cleanups.push(() => removeDir(cwd));

    const dev = await startDev(cwd, await getFreePort());
    cleanups.push(dev.stop);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => errorSpy.mockRestore());

    const entry = join(cwd, "src", "index.ts");
    const source = readFileSync(entry, "utf8");
    writeFileSync(
      entry,
      source.replace('name: "product-search-result"', 'name: "missing-view"')
    );

    await waitFor(async () =>
      errorSpy.mock.calls.some((call) =>
        call
          .map(String)
          .join(" ")
          .includes("which is not in the primed views registry")
      )
        ? true
        : undefined
    );

    const tools = await mcpRequest(dev.url, "tools/list", {}, { ui: true });
    const searchTool = (
      tools["result"] as {
        tools: { name: string; _meta?: Record<string, unknown> }[];
      }
    ).tools.find((tool) => tool.name === "search-products");
    expect(searchTool?._meta?.["ui"]).toMatchObject({
      resourceUri: "ui://views/product-search-result.html",
    });
  }, 60_000);

  it("discards a candidate superseded while its server entry is evaluating", async () => {
    const cwd = copyFixture("dev-stale-reload-generation", "views");
    cleanups.push(() => removeDir(cwd));

    const dev = await startDev(cwd, await getFreePort());
    cleanups.push(dev.stop);

    const entry = join(cwd, "src", "index.ts");
    const marker = join(cwd, ".stale-generation-started");
    const source = readFileSync(entry, "utf8");
    writeFileSync(
      entry,
      [
        `import { writeFileSync as markGeneration } from "node:fs";`,
        `markGeneration(${JSON.stringify(marker)}, "started");`,
        `await new Promise((resolve) => setTimeout(resolve, 250));`,
        source.replace("Search products", "Stale description"),
      ].join("\n")
    );

    await waitFor(async () => (existsSync(marker) ? true : undefined));
    writeFileSync(
      entry,
      source.replace("Search products", "Latest description")
    );

    await waitFor(async () => {
      const body = await mcpRequest(dev.url, "tools/list", {}, { ui: true });
      const tool = (
        body["result"] as { tools: { name: string; description?: string }[] }
      ).tools.find((candidate) => candidate.name === "search-products");
      return tool?.description === "Latest description" ? true : undefined;
    });

    expect(
      dev.logs.filter((line) => line === "[mcp-use] reloaded server entry")
    ).toHaveLength(1);
  }, 60_000);

  it("refreshes resource display metadata when frontend config changes", async () => {
    const cwd = copyFixture("dev-view-config", "views");
    cleanups.push(() => removeDir(cwd));
    const dev = await startDev(cwd, await getFreePort());
    cleanups.push(dev.stop);
    const uri = "ui://views/product-search-result.html";
    const viewPath = join(cwd, "views", "product-search-result", "view.tsx");
    const before = await mcpRequest(dev.url, "resources/read", { uri });
    expect(
      (before["result"] as { contents: { _meta: Record<string, unknown> }[] })
        .contents[0]?._meta["openai/ui"]
    ).toMatchObject({ preferredDisplayMode: "fullscreen" });
    writeFileSync(
      viewPath,
      readFileSync(viewPath, "utf8").replace(
        'preferredDisplayMode: "fullscreen"',
        'preferredDisplayMode: "inline"'
      )
    );
    await waitFor(async () => {
      const read = await mcpRequest(dev.url, "resources/read", { uri });
      const meta = (
        read["result"] as { contents: { _meta: Record<string, unknown> }[] }
      ).contents[0]?._meta["openai/ui"] as { preferredDisplayMode?: string };
      return meta.preferredDisplayMode === "inline" ? true : undefined;
    });
  }, 60_000);

  it("hot-updates a view.tsx edit without a full document reload", async () => {
    // Regression: without React Fast Refresh (auto-injected
    // @vitejs/plugin-react + the refresh preamble in the virtual entry),
    // every view.tsx edit fell back to Vite `full-reload` — reloading the
    // srcdoc iframe document and wiping all view state.
    const cwd = copyFixture("dev-views-hmr", "views");
    cleanups.push(() => removeDir(cwd));

    const port = await getFreePort();
    const dev = await startDev(cwd, port);
    cleanups.push(dev.stop);
    const base = dev.url.replace(/\/mcp$/, "");

    // The virtual entry pins the Fast Refresh contract: preamble first,
    // self-accept last.
    const entryResponse = await fetch(
      `${base}/@id/__x00__virtual:mcp-use/views/product-search-result`
    );
    expect(entryResponse.status).toBe(200);
    const entryJs = await entryResponse.text();
    expect(entryJs).toContain("@vitejs/plugin-react/preamble");
    expect(entryJs).toContain("import.meta.hot.accept()");
    expect(entryJs).toContain("import * as viewModule from");
    expect(entryJs).toContain("bootstrapView(viewModule)");

    const messages: { type: string; updates?: { path: string }[] }[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/`, "vite-hmr");
    ws.addEventListener("message", (event) => {
      messages.push(
        JSON.parse(String(event.data)) as (typeof messages)[number]
      );
    });
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve());
      ws.addEventListener("error", () =>
        reject(new Error("HMR websocket failed to connect"))
      );
    });
    cleanups.push(() => ws.close());

    // Browser diagnostics use the same dev socket and cannot leak raw payloads.
    ws.send(
      JSON.stringify({
        type: "custom",
        event: "mcp-use:context-diagnostic",
        data: {
          event: "blocked",
          seq: 1,
          secret: "private-attachment-payload",
        },
      })
    );
    const diagnostic = await waitFor(async () =>
      dev.logs.find((line) => line.includes("[mcp-use context]"))
    );
    expect(diagnostic).toContain('"event":"blocked"');
    expect(diagnostic).not.toContain("private-attachment-payload");

    // Populate the client module graph the way a browser loading the view
    // document would: fetch each module and, recursively, its static
    // imports. A 504 is Vite's "outdated optimize dep" — retry like a
    // browser reload of the request would.
    const seen = new Set<string>();
    const loadModule = async (url: string): Promise<void> => {
      const abs = url.startsWith("http") ? url : `${base}${url}`;
      if (seen.has(abs) || seen.size > 60) return;
      seen.add(abs);
      let response = await fetch(abs);
      if (response.status === 504) {
        response = await fetch(abs);
      }
      if (!response.ok) return;
      const js = await response.text();
      const imports = [...js.matchAll(/from\s+"([^"]+)"|import\s+"([^"]+)"/g)]
        .map((m) => m[1] ?? m[2])
        .filter((s): s is string => s !== undefined && s.startsWith("/"));
      for (const specifier of imports) {
        await loadModule(specifier);
      }
    };
    await loadModule("/@id/__x00__virtual:mcp-use/views/product-search-result");
    const viewModule = await fetch(
      `${base}/views/product-search-result/view.tsx`
    );
    // Fast Refresh wrapped the view component module.
    expect(await viewModule.text()).toContain("RefreshRuntime");

    // Cold-loading the view runtime must not ask the iframe to reload. A
    // srcdoc guest is torn down by a full reload before its module graph can
    // finish, so lazy optimizer discovery otherwise becomes a reload loop.
    await new Promise((r) => setTimeout(r, 1000));
    expect(messages.filter((m) => m.type === "full-reload")).toEqual([]);
    messages.length = 0;

    const viewPath = join(cwd, "views", "product-search-result", "view.tsx");
    const viewSource = readFileSync(viewPath, "utf8");
    // Remote or synced filesystems can surface an editor save as unlink + add
    // rather than a simple change event. This must stay on the client HMR
    // path: rebuilding the MCP server publishes catalog invalidations, which
    // remount the Inspector result and wipes component state.
    rmSync(viewPath);
    writeFileSync(viewPath, viewSource.replace("results", "hot-results"));

    const update = await waitFor(async () =>
      messages.find(
        (m) =>
          m.type === "update" &&
          m.updates?.some((u) => u.path.endsWith("/view.tsx"))
      )
    );
    expect(update).toBeDefined();
    expect(messages.filter((m) => m.type === "full-reload")).toEqual([]);
    await new Promise((r) => setTimeout(r, 200));
    expect(
      dev.logs.filter((line) => line === "[mcp-use] reloaded server entry")
    ).toEqual([]);
  }, 60_000);

  it("runs two dev servers concurrently with HMR on each main port", async () => {
    // Regression: the HMR websocket must ride the main HTTP listener
    // (server.hmr.server), not a fixed side port — a hardcoded HMR port made
    // the second concurrent `mcp-use dev` process fail to bind.
    const cwdA = copyFixture("dev-views-a", "views");
    const cwdB = copyFixture("dev-views-b", "views");
    cleanups.push(
      () => removeDir(cwdA),
      () => removeDir(cwdB)
    );

    const portA = await getFreePort();
    const devA = await startDev(cwdA, portA);
    cleanups.push(devA.stop);
    const portB = await getFreePort();
    const devB = await startDev(cwdB, portB);
    cleanups.push(devB.stop);

    // Vite's HMR client speaks the `vite-hmr` subprotocol and greets with a
    // `connected` message; an upgrade succeeding on the MAIN port proves the
    // websocket shares the one listener.
    const probeHmr = async (port: number): Promise<string> =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/`, "vite-hmr");
        const timer = setTimeout(() => {
          ws.close();
          reject(new Error(`no HMR greeting on port ${port}`));
        }, 10_000);
        ws.addEventListener("message", (event) => {
          clearTimeout(timer);
          ws.close();
          resolve(String(event.data));
        });
        ws.addEventListener("error", () => {
          clearTimeout(timer);
          reject(new Error(`websocket upgrade failed on port ${port}`));
        });
      });

    expect(await probeHmr(portA)).toContain("connected");
    expect(await probeHmr(portB)).toContain("connected");

    // Both servers keep serving MCP + view documents side by side.
    for (const dev of [devA, devB]) {
      const readBody = await mcpRequest(
        dev.url,
        "resources/read",
        {
          uri: "ui://views/product-search-result.html",
        },
        { ui: true }
      );
      const docHtml = (readBody["result"] as { contents: { text: string }[] })
        .contents[0]!.text;
      expect(docHtml).toContain("/@vite/client");
    }
  }, 90_000);
});
