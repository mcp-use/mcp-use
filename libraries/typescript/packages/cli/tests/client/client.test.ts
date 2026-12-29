import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const AUTHORIZATION_LAUNCHER_URL = "http://127.0.0.1:33418/authorize";

const mocks = vi.hoisted(() => ({
  closePrompt: vi.fn(),
  connectCall: vi.fn(),
  connectError: undefined as unknown,
  config: undefined as
    | {
        mcpServers: Record<
          string,
          {
            authProvider?: unknown;
            clientOptions?: { supportedProtocolVersions?: string[] };
            protocolNegotiation?: "auto" | "legacy" | { pin: "2026-07-28" };
            url?: string;
          }
        >;
      }
    | undefined,
  createInterface: vi.fn(),
  loadClientPackage: vi.fn(),
  logger: { level: "info" },
  openBrowser: vi.fn(),
  openerReturned: vi.fn(),
  oauthCompletion: undefined as Promise<void> | undefined,
  question: vi.fn(),
  triggerOAuth: false,
}));

vi.mock("node:readline/promises", () => ({
  createInterface: mocks.createInterface,
}));

vi.mock("../../src/client/load-client.js", () => ({
  loadClientPackage: mocks.loadClientPackage,
}));

vi.mock("../../src/core/open-browser.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/core/open-browser.js")>();
  return { ...actual, openBrowser: mocks.openBrowser };
});

const connection = {
  authenticate: vi.fn(),
  authorization: undefined as
    | {
        mode: "mixed";
        authenticated: boolean;
        resource?: string;
      }
    | undefined,
  callTool: vi.fn(),
  discoverAuthorization: vi.fn(),
  disconnect: vi.fn(),
  getPrompt: vi.fn(),
  listPrompts: vi.fn(),
  listResources: vi.fn(),
  listTools: vi.fn(),
  readResource: vi.fn(),
};

let homeDirectory: string;
let runClient: (argv: readonly string[]) => Promise<number>;
let stdout = "";
let stderr = "";
let stdinTtyDescriptor: PropertyDescriptor | undefined;

beforeEach(async () => {
  vi.resetAllMocks();
  vi.resetModules();
  mocks.config = undefined;
  mocks.connectError = undefined;
  mocks.connectCall.mockReset();
  mocks.triggerOAuth = false;
  mocks.oauthCompletion = undefined;
  mocks.logger.level = "info";
  homeDirectory = await mkdtemp(join(tmpdir(), "mcp-use-client-"));
  vi.stubEnv("HOME", homeDirectory);
  vi.stubEnv("USERPROFILE", homeDirectory);
  stdinTtyDescriptor = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  setStdinTty(false);

  stdout = "";
  stderr = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdout += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderr += String(chunk);
    return true;
  });

  connection.callTool.mockResolvedValue({
    content: [{ type: "text", text: "called" }],
  });
  connection.discoverAuthorization.mockImplementation(
    async () => connection.authorization
  );
  connection.authenticate.mockResolvedValue(undefined);
  connection.authorization = undefined;
  connection.disconnect.mockResolvedValue(undefined);
  connection.getPrompt.mockResolvedValue({
    messages: [{ role: "user", content: { type: "text", text: "Hello, Ada" } }],
  });
  connection.listPrompts.mockResolvedValue([{ name: "hello" }]);
  connection.listResources.mockResolvedValue([{ uri: "file:///notes.txt" }]);
  connection.listTools.mockResolvedValue([
    { name: "echo", description: "Echo input" },
  ]);
  connection.readResource.mockResolvedValue({
    contents: [{ uri: "file:///notes.txt", text: "notes" }],
  });

  mocks.question.mockResolvedValue("");
  mocks.createInterface.mockReturnValue({
    close: mocks.closePrompt,
    question: mocks.question,
  });
  mocks.loadClientPackage.mockResolvedValue({
    logger: mocks.logger,
    createOAuthProvider: async (
      _url: string,
      options: { openBrowser: (url: string) => Promise<void> }
    ) => ({
      options,
      // Like the Node provider: settles when this sign-in attempt ends.
      getAuthorizationCode: () =>
        mocks.oauthCompletion ?? new Promise<never>(() => {}),
    }),
    MCPClient: class {
      constructor(config: {
        mcpServers: Record<string, { authProvider?: unknown }>;
      }) {
        mocks.config = config;
      }

      async connect(name: string): Promise<typeof connection> {
        mocks.connectCall(name);
        if (mocks.connectError !== undefined) throw mocks.connectError;
        const provider = mocks.config?.mcpServers[name]?.authProvider as
          | { options: { openBrowser: (url: string) => Promise<void> } }
          | undefined;
        if (mocks.triggerOAuth && provider !== undefined) {
          await provider.options.openBrowser(AUTHORIZATION_LAUNCHER_URL);
          mocks.openerReturned();
          if (mocks.logger.level === "silent") {
            await new Promise<never>(() => {});
          }
          // Like the SDK, wait for the loopback callback after the opener.
          await mocks.oauthCompletion;
        }
        return connection;
      }
    },
  });

  ({ runClient } = await import("../../src/client/client.js"));
});

afterEach(async () => {
  if (stdinTtyDescriptor === undefined) {
    Reflect.deleteProperty(process.stdin, "isTTY");
  } else {
    Object.defineProperty(process.stdin, "isTTY", stdinTtyDescriptor);
  }
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(homeDirectory, { recursive: true, force: true });
});

describe("client JSON output", () => {
  it("redacts URL credentials, query values, and fragments from results", async () => {
    const rawUrl =
      "https://user-secret:password-secret@mcp.example.com/mcp?token=query-secret#fragment-secret";

    await expect(
      runClient(["connect", "signed-url", rawUrl, "--no-oauth", "--json"])
    ).resolves.toBe(0);

    expect(stdout).not.toContain("user-secret");
    expect(stdout).not.toContain("password-secret");
    expect(stdout).not.toContain("query-secret");
    expect(stdout).not.toContain("fragment-secret");
    expect(JSON.parse(stdout)).toMatchObject({
      name: "signed-url",
      url: expect.stringContaining("REDACTED"),
    });
    expect(mocks.config?.mcpServers["signed-url"]).toMatchObject({
      url: rawUrl,
    });

    stdout = "";
    await expect(runClient(["list", "--json"])).resolves.toBe(0);
    expect(stdout).not.toContain("user-secret");
    expect(stdout).not.toContain("password-secret");
    expect(stdout).not.toContain("query-secret");
    expect(stdout).not.toContain("fragment-secret");
  });

  it("returns structured OAuth recovery without URL, state, logs, or browser", async () => {
    mocks.triggerOAuth = true;

    await expect(
      runClient([
        "connect",
        "oauth-json",
        "https://mcp.example.com/mcp",
        "--json",
      ])
    ).resolves.toBe(1);

    expect(stdout).toBe("");
    expect(stderr.trim().split("\n")).toHaveLength(1);
    expect(stderr).not.toContain(AUTHORIZATION_LAUNCHER_URL);
    expect(stderr).not.toContain("state=test");
    expect(JSON.parse(stderr)).toEqual({
      error: {
        code: "oauth_interaction_required",
        message:
          "OAuth interaction is required; retry this command without --json in a terminal.",
        details: {
          server: "oauth-json",
          nextSteps: [
            {
              description: "Authenticate interactively in a terminal",
              command: "mcp-use client connect oauth-json <url> --no-open",
            },
          ],
        },
      },
    });
    expect(mocks.openBrowser).not.toHaveBeenCalled();
    expect(mocks.logger.level).toBe("silent");
    expect(mocks.loadClientPackage).toHaveBeenCalledWith({
      allowInstall: false,
    });
  });

  it("accepts --json throughout every data-returning command", async () => {
    await expect(
      runClient([
        "connect",
        "demo",
        "https://mcp.example.com/mcp",
        "--no-oauth",
      ])
    ).resolves.toBe(0);

    const cases: Array<{ argv: string[]; expected: unknown }> = [
      {
        argv: ["--json", "list"],
        expected: [
          {
            name: "demo",
            oauth: false,
            protocol: "auto",
            url: "https://mcp.example.com/mcp",
          },
        ],
      },
      {
        argv: ["demo", "--json", "tools", "list"],
        expected: [{ name: "echo", description: "Echo input" }],
      },
      {
        argv: ["demo", "tools", "--json", "describe", "echo"],
        expected: { name: "echo", description: "Echo input" },
      },
      {
        argv: ["demo", "tools", "call", "echo", '{"value":1}', "--json"],
        expected: { content: [{ type: "text", text: "called" }] },
      },
      {
        argv: ["demo", "resources", "list", "--json"],
        expected: [{ uri: "file:///notes.txt" }],
      },
      {
        argv: ["demo", "resources", "--json", "read", "file:///notes.txt"],
        expected: {
          contents: [{ uri: "file:///notes.txt", text: "notes" }],
        },
      },
      {
        argv: ["demo", "prompts", "list", "--json"],
        expected: [{ name: "hello" }],
      },
      {
        argv: ["demo", "prompts", "get", "--json", "hello", "name=Ada"],
        expected: {
          messages: [
            {
              role: "user",
              content: { type: "text", text: "Hello, Ada" },
            },
          ],
        },
      },
      {
        argv: ["--json", "demo", "auth", "status"],
        expected: { name: "demo", oauth: false, authenticated: false },
      },
      {
        argv: ["demo", "auth", "logout", "--yes", "--json"],
        expected: { loggedOut: "demo" },
      },
    ];

    for (const testCase of cases) {
      stdout = "";
      stderr = "";
      await expect(runClient(testCase.argv)).resolves.toBe(0);
      expect(stdout.endsWith("\n")).toBe(true);
      expect(stdout.match(/\n/g)).toHaveLength(1);
      expect(JSON.parse(stdout)).toEqual(testCase.expected);
      expect(stderr).toBe("");
    }
  });

  it("emits one JSON error envelope without stdout", async () => {
    await runClient([
      "connect",
      "demo",
      "https://mcp.example.com/mcp",
      "--no-oauth",
    ]);
    stdout = "";
    stderr = "";

    await expect(
      runClient(["demo", "tools", "describe", "missing", "--json"])
    ).resolves.toBe(2);

    expect(stdout).toBe("");
    expect(JSON.parse(stderr)).toEqual({
      error: { code: "usage_error", message: "Tool not found: missing" },
    });
    expect(stderr.match(/\n/g)).toHaveLength(1);
  });

  it("redacts static headers and signed URL components from connection errors", async () => {
    const headerSecret = "header-token-secret";
    const querySecret = "query-token-secret";
    mocks.connectError = new Error(
      `Rejected Bearer ${headerSecret} while fetching https://mcp.example.com/mcp?token=${querySecret}`
    );

    await expect(
      runClient([
        "connect",
        "secret-error",
        `https://mcp.example.com/mcp?token=${querySecret}`,
        "--no-oauth",
        "-H",
        `Authorization: Bearer ${headerSecret}`,
        "--json",
      ])
    ).resolves.toBe(1);

    expect(stdout).toBe("");
    expect(stderr).not.toContain(headerSecret);
    expect(stderr).not.toContain(querySecret);
    expect(JSON.parse(stderr)).toMatchObject({
      error: {
        code: "command_failed",
        message: expect.stringContaining("[REDACTED]"),
      },
    });
  });

  it("retains a failed tool result in JSON error details", async () => {
    await runClient([
      "connect",
      "demo",
      "https://mcp.example.com/mcp",
      "--no-oauth",
    ]);
    const result = {
      content: [{ type: "text", text: "bad input" }],
      isError: true,
    };
    connection.callTool.mockResolvedValueOnce(result);
    stdout = "";
    stderr = "";

    await expect(
      runClient(["--json", "demo", "tools", "call", "echo"])
    ).resolves.toBe(1);

    expect(stdout).toBe("");
    expect(JSON.parse(stderr)).toEqual({
      error: {
        code: "tool_error",
        message: "Tool echo returned an error.",
        details: result,
      },
    });
  });
});

describe("client human-readable output", () => {
  it("reports mixed auth without blocking connect", async () => {
    connection.authorization = {
      mode: "mixed",
      authenticated: false,
      resource: "https://mcp.example.com/mcp",
    };

    await expect(
      runClient(["connect", "mixed", "https://mcp.example.com/mcp"])
    ).resolves.toBe(0);

    expect(stdout).toContain("Connected and saved mixed.");
    expect(stdout).toContain("This server is using mixed auth.");
    expect(stdout).toContain("mcp-use client mixed auth login");
  });

  it("redacts credentials from mixed-auth resource metadata in JSON", async () => {
    connection.authorization = {
      mode: "mixed",
      authenticated: false,
      resource:
        "https://user-secret:password-secret@mcp.example.com/mcp?token=query-secret#fragment-secret",
    };

    await expect(
      runClient([
        "connect",
        "mixed-json",
        "https://mcp.example.com/mcp",
        "--json",
      ])
    ).resolves.toBe(0);

    expect(stdout).not.toContain("user-secret");
    expect(stdout).not.toContain("password-secret");
    expect(stdout).not.toContain("query-secret");
    expect(stdout).not.toContain("fragment-secret");
    expect(JSON.parse(stdout).authorization.resource).toContain("REDACTED");
  });

  it("authenticates an already-connected mixed server on demand", async () => {
    await runClient(["connect", "mixed-login", "https://mcp.example.com/mcp"]);
    stdout = "";

    await expect(
      runClient(["mixed-login", "auth", "login", "--json"])
    ).resolves.toBe(0);

    expect(connection.authenticate).toHaveBeenCalledOnce();
    expect(JSON.parse(stdout)).toEqual({
      name: "mixed-login",
      authenticated: true,
    });
  });

  it("points JSON auth recovery back to the auth login command", async () => {
    await runClient([
      "connect",
      "mixed-login-json",
      "https://mcp.example.com/mcp",
    ]);
    stdout = "";
    stderr = "";
    mocks.triggerOAuth = true;

    await expect(
      runClient(["mixed-login-json", "auth", "login", "--json"])
    ).resolves.toBe(1);

    expect(JSON.parse(stderr)).toMatchObject({
      error: {
        code: "oauth_interaction_required",
        details: {
          nextSteps: [
            {
              command: "mcp-use client mixed-login-json auth login",
            },
          ],
        },
      },
    });
  });

  it("prints a failed tool's error text", async () => {
    await runClient([
      "connect",
      "tool-error",
      "https://mcp.example.com/mcp",
      "--no-oauth",
    ]);
    connection.callTool.mockResolvedValueOnce({
      content: [
        { type: "text", text: "name: expected string, received undefined" },
        { type: "image", data: "aGk=", mimeType: "image/png" },
        { type: "text", text: "age: expected number, received string" },
      ],
      isError: true,
    });
    stdout = "";
    stderr = "";

    await expect(
      runClient(["tool-error", "tools", "call", "echo"])
    ).resolves.toBe(1);

    expect(stdout).toBe("");
    expect(stderr).toBe(
      "Tool echo returned an error:\n" +
        "name: expected string, received undefined\n" +
        "age: expected number, received string\n"
    );
  });

  it("keeps the indentation of a failed tool's error text", async () => {
    await runClient([
      "connect",
      "tool-error-indented",
      "https://mcp.example.com/mcp",
      "--no-oauth",
    ]);
    connection.callTool.mockResolvedValueOnce({
      content: [
        { type: "text", text: "    at parse (input.json:3:5)\n" },
        { type: "text", text: "    at load (index.js:10:1)\n" },
      ],
      isError: true,
    });
    stdout = "";
    stderr = "";

    await expect(
      runClient(["tool-error-indented", "tools", "call", "echo"])
    ).resolves.toBe(1);

    expect(stdout).toBe("");
    expect(stderr).toBe(
      "Tool echo returned an error:\n" +
        "    at parse (input.json:3:5)\n" +
        "    at load (index.js:10:1)\n"
    );
  });

  it("reports a failed tool that returns no text", async () => {
    await runClient([
      "connect",
      "tool-error-empty",
      "https://mcp.example.com/mcp",
      "--no-oauth",
    ]);
    connection.callTool.mockResolvedValueOnce({
      content: [
        { type: "image", data: "aGk=", mimeType: "image/png" },
        { type: "text", text: "  \n" },
      ],
      isError: true,
    });
    stdout = "";
    stderr = "";

    await expect(
      runClient(["tool-error-empty", "tools", "call", "echo"])
    ).resolves.toBe(1);

    expect(stdout).toBe("");
    expect(stderr).toBe("Tool echo returned an error.\n");
  });

  it("separates tool names and descriptions with a hyphen", async () => {
    await expect(
      runClient([
        "connect",
        "human-output",
        "https://mcp.example.com/mcp",
        "--no-oauth",
      ])
    ).resolves.toBe(0);
    stdout = "";

    await expect(runClient(["human-output", "tools", "list"])).resolves.toBe(0);

    expect(stdout).toBe("echo - Echo input\n");
    expect(stderr).toBe("");
  });
});

describe("client protocol selection", () => {
  it.each([
    {
      protocol: "auto",
      expected: {
        protocolNegotiation: "auto",
      },
    },
    {
      protocol: "modern",
      expected: {
        protocolNegotiation: { pin: "2026-07-28" },
      },
    },
    {
      protocol: "legacy",
      expected: {
        clientOptions: {
          supportedProtocolVersions: ["2025-11-25"],
        },
        protocolNegotiation: "legacy",
      },
    },
  ] as const)(
    "maps --protocol $protocol to the official SDK negotiation options",
    async ({ protocol, expected }) => {
      await expect(
        runClient([
          "connect",
          `protocol-${protocol}`,
          "https://mcp.example.com/mcp",
          "--no-oauth",
          "--protocol",
          protocol,
        ])
      ).resolves.toBe(0);

      expect(mocks.config?.mcpServers[`protocol-${protocol}`]).toMatchObject(
        expected
      );
    }
  );

  it.each([
    {
      protocol: "legacy",
      upstream:
        "Unsupported protocol version: 2025-11-25; supported: 2026-07-28",
      message: "Server does not support the requested legacy protocol.",
    },
    {
      protocol: "modern",
      upstream: "The server did not offer pinned protocol version 2026-07-28",
      message:
        "Server does not support the requested modern protocol (stateless/sessionless, no fallback).",
    },
  ] as const)(
    "reports a named mismatch error for strict $protocol mode",
    async ({ protocol, upstream, message }) => {
      mocks.connectError = new Error(upstream);

      await expect(
        runClient([
          "connect",
          `mismatch-${protocol}`,
          "https://mcp.example.com/mcp",
          "--no-oauth",
          "--protocol",
          protocol,
          "--json",
        ])
      ).resolves.toBe(1);

      expect(stdout).toBe("");
      expect(JSON.parse(stderr)).toEqual({
        error: { code: "protocol_mismatch", message },
      });
      expect(stderr).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    }
  );
});

describe("client OAuth browser UX", () => {
  it("waits for Enter before opening a browser in an interactive TTY", async () => {
    setStdinTty(true);
    mocks.triggerOAuth = true;
    const signIn = deferred();
    mocks.oauthCompletion = signIn.promise;
    mocks.openBrowser.mockImplementation(() => signIn.resolve());

    await expect(
      runClient(["connect", "oauth", "https://mcp.example.com/mcp"])
    ).resolves.toBe(0);

    expect(mocks.question).toHaveBeenCalledOnce();
    expect(mocks.question).toHaveBeenCalledWith(
      "This server requires OAuth. Press Enter to open your browser.",
      { signal: expect.any(AbortSignal) }
    );
    expect(mocks.openBrowser).toHaveBeenCalledWith(AUTHORIZATION_LAUNCHER_URL);
    expect(mocks.question.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.openBrowser.mock.invocationCallOrder[0]!
    );
    expect(stderr).toBe("");
  });

  it("hides SDK info logs unless a log level is set in the environment", async () => {
    vi.stubEnv("MCP_USE_LOG_LEVEL", undefined);
    vi.stubEnv("DEBUG", undefined);
    await expect(
      runClient(["connect", "quiet-logs", "https://mcp.example.com/mcp"])
    ).resolves.toBe(0);
    expect(mocks.logger.level).toBe("warn");

    mocks.logger.level = "info";
    vi.stubEnv("MCP_USE_LOG_LEVEL", "debug");
    await expect(
      runClient(["connect", "debug-logs", "https://mcp.example.com/mcp"])
    ).resolves.toBe(0);
    expect(mocks.logger.level).toBe("info");
  });

  it("forwards --timeout as both timeout and maxTotalTimeout to callTool", async () => {
    await runClient([
      "connect",
      "slow",
      "https://mcp.example.com/mcp",
      "--no-oauth",
    ]);
    await expect(
      runClient(["slow", "tools", "call", "echo", "--timeout", "500"])
    ).resolves.toBe(0);

    expect(connection.callTool).toHaveBeenCalledWith(
      "echo",
      {},
      { timeout: 500, maxTotalTimeout: 500 }
    );
  });

  it("returns from the browser callback before Enter so the connection timeout cannot end the prompt", async () => {
    setStdinTty(true);
    mocks.triggerOAuth = true;
    const enter = deferred<string>();
    mocks.question.mockReturnValue(enter.promise);
    const signIn = deferred();
    mocks.oauthCompletion = signIn.promise;

    const result = runClient([
      "connect",
      "slow-enter",
      "https://mcp.example.com/mcp",
    ]);
    await vi.waitFor(() => expect(mocks.openerReturned).toHaveBeenCalledOnce());
    expect(mocks.openBrowser).not.toHaveBeenCalled();

    enter.resolve("");
    await vi.waitFor(() =>
      expect(mocks.openBrowser).toHaveBeenCalledWith(AUTHORIZATION_LAUNCHER_URL)
    );
    signIn.resolve();
    await expect(result).resolves.toBe(0);
    expect(mocks.closePrompt).toHaveBeenCalledOnce();
  });

  it("prompts again when auth login starts OAuth after connecting", async () => {
    setStdinTty(true);
    await runClient(["connect", "late-login", "https://mcp.example.com/mcp"]);
    const signIn = deferred();
    mocks.oauthCompletion = signIn.promise;
    mocks.openBrowser.mockImplementation(() => signIn.resolve());
    connection.authenticate.mockImplementation(async () => {
      const provider = mocks.config?.mcpServers["late-login"]?.authProvider as {
        options: { openBrowser: (url: string) => Promise<void> };
      };
      await provider.options.openBrowser(AUTHORIZATION_LAUNCHER_URL);
      await signIn.promise;
    });

    await expect(runClient(["late-login", "auth", "login"])).resolves.toBe(0);

    expect(mocks.question).toHaveBeenCalledOnce();
    expect(mocks.openBrowser).toHaveBeenCalledWith(AUTHORIZATION_LAUNCHER_URL);
  });

  it("closes a pending prompt when OAuth fails before Enter", async () => {
    setStdinTty(true);
    mocks.triggerOAuth = true;
    mocks.question.mockImplementation(
      (_message: string, options: { signal: AbortSignal }) =>
        new Promise<string>((_resolve, reject) => {
          options.signal.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError"))
          );
        })
    );
    const signIn = deferred();
    mocks.oauthCompletion = signIn.promise;

    const result = runClient([
      "connect",
      "expired",
      "https://mcp.example.com/mcp",
    ]);
    await vi.waitFor(() => expect(mocks.openerReturned).toHaveBeenCalledOnce());
    signIn.reject(new Error("No callback received within 300000ms"));

    await expect(result).resolves.toBe(1);
    await vi.waitFor(() => expect(mocks.closePrompt).toHaveBeenCalledOnce());
    expect(mocks.openBrowser).not.toHaveBeenCalled();
    expect(stderr).toContain("No callback received within 300000ms");
    expect(stderr).not.toContain(AUTHORIZATION_LAUNCHER_URL);
  });

  it("prints the URL when the Enter prompt cannot read stdin", async () => {
    setStdinTty(true);
    mocks.triggerOAuth = true;
    mocks.question.mockRejectedValue(new Error("stdin closed"));
    const signIn = deferred();
    mocks.oauthCompletion = signIn.promise;

    const result = runClient([
      "connect",
      "no-stdin",
      "https://mcp.example.com/mcp",
    ]);
    await vi.waitFor(() =>
      expect(stderr).toContain(
        `Open this URL to authenticate:\n${AUTHORIZATION_LAUNCHER_URL}\n`
      )
    );
    expect(mocks.openBrowser).not.toHaveBeenCalled();
    signIn.resolve();
    await expect(result).resolves.toBe(0);
  });

  it.each([
    { label: "non-TTY", tty: false, before: [], after: [] },
    { label: "--no-open", tty: true, before: [], after: ["--no-open"] },
  ])(
    "prints the URL without prompting or opening under $label",
    async (mode) => {
      setStdinTty(mode.tty);
      mocks.triggerOAuth = true;

      await expect(
        runClient([
          ...mode.before,
          "connect",
          `oauth-${mode.label.replace(/[^a-z]/gi, "")}`,
          "https://mcp.example.com/mcp",
          ...mode.after,
        ])
      ).resolves.toBe(0);

      expect(mocks.question).not.toHaveBeenCalled();
      expect(mocks.openBrowser).not.toHaveBeenCalled();
      expect(stderr).toBe(
        `Open this URL to authenticate:\n${AUTHORIZATION_LAUNCHER_URL}\n`
      );
    }
  );
});

function setStdinTty(value: boolean): void {
  Object.defineProperty(process.stdin, "isTTY", {
    configurable: true,
    value,
  });
}

function deferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
