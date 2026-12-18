import { Hono } from "hono";
import { JSDOM } from "jsdom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";

import { registerInspectorShell } from "../../src/server/inspector-shell.js";

describe("Inspector shell", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("loads the browser bundle from the installed package route", async () => {
    const app = new Hono();
    registerInspectorShell(
      app,
      {
        inspectorMode: "standalone",
      },
      "/mcp"
    );

    const response = await app.request("http://localhost/mcp/inspector");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toMatch(
      /<script type="module" src="\/mcp\/inspector\/assets\/inspector\.js\?v=.+"><\/script>/
    );
    expect(html).toMatch(
      /<link rel="stylesheet" href="\/mcp\/inspector\/assets\/inspector\.css\?v=.+" \/>/
    );
    expect(html).toContain('window.__MCP_INSPECTOR_MODE__ = "standalone"');
  });

  it("enables dev CLI controls only for mcp-use dev", async () => {
    vi.stubEnv("MCP_USE_DEV_CLI", "1");
    const app = new Hono();
    registerInspectorShell(app);

    const response = await app.request("http://localhost/inspector");

    expect(await response.text()).toContain("window.__MCP_DEV_CLI__ = true");
  });
});

describe("Inspector sandbox", () => {
  beforeEach(() => {
    vi.stubEnv("MCP_INSPECTOR_FRAME_ANCESTORS", undefined);
    vi.stubEnv("MCP_INSPECTOR_SANDBOX_PARENTS", undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  async function sandbox(url: string, sandboxOrigin?: string) {
    const app = new Hono();
    registerInspectorShell(app, { sandboxOrigin }, "/mcp");
    const response = await app.request(url);
    const dom = new JSDOM(await response.text(), {
      url,
      runScripts: "dangerously",
    });
    const { window } = dom;
    onTestFinished(() => window.close());
    const frame = window.document.querySelector("iframe")!;
    const send = (origin: string, html = "<p>Ready</p>") => {
      window.dispatchEvent(
        new window.MessageEvent("message", {
          source: window.parent,
          origin,
          data: {
            method: "ui/notifications/sandbox-resource-ready",
            params: { html },
          },
        })
      );
      return frame.srcdoc;
    };
    return { policy: response.headers.get("content-security-policy"), send };
  }

  it.each([
    ["http://127.0.0.1:8080", "http://localhost:8080"],
    ["http://localhost:8080", "http://127.0.0.1:8080"],
  ])(
    "keeps the loopback pair on the Inspector port for %s",
    async (relay, host) => {
      const { policy, send } = await sandbox(
        `${relay}/mcp/inspector/sandbox?parentOrigin=https://other.example`
      );
      expect(policy).toBe(`frame-ancestors 'self' ${host}`);
      expect(send("https://other.example")).toBe("");
      expect(send("http://localhost:8081")).toBe("");
      expect(send(host)).toContain("<p>Ready</p>");
      expect(send(relay, "<p>Changed</p>")).toContain("<p>Ready</p>");
    }
  );

  it("allows only the same origin by default on a hosted Inspector", async () => {
    const { policy, send } = await sandbox(
      "https://sandbox-inspector.example.com/mcp/inspector/sandbox"
    );
    expect(policy).toBe("frame-ancestors 'self'");
    expect(send("https://inspector.example.com")).toBe("");
    expect(send("https://sandbox-inspector.example.com")).toContain(
      "<p>Ready</p>"
    );
  });

  it("keeps outer embedders separate from relay parents", async () => {
    vi.stubEnv(
      "MCP_INSPECTOR_FRAME_ANCESTORS",
      "https://embed.example https://*.team.example"
    );
    const { policy, send } = await sandbox(
      "https://inspector.example/mcp/inspector/sandbox"
    );
    expect(policy).toBe(
      "frame-ancestors 'self' https://embed.example https://*.team.example"
    );
    expect(send("https://embed.example")).toBe("");
    expect(send("https://inspector.example")).toContain("<p>Ready</p>");
  });

  it.each(["https://inspector.example.com", "https://example.com"])(
    "supports a configured cloud relay for %s",
    async (origin) => {
      const { policy, send } = await sandbox(
        "https://sandbox-inspector.example.com/mcp/inspector/sandbox",
        "https://sandbox-inspector.example.com"
      );
      expect(policy).toBe(
        "frame-ancestors 'self' https://inspector.example.com https://example.com"
      );
      expect(send("https://other.example.com")).toBe("");
      expect(send(origin)).toContain("<p>Ready</p>");
    }
  );

  it("supports an explicit parent for a custom relay host", async () => {
    vi.stubEnv("MCP_INSPECTOR_SANDBOX_PARENTS", "https://app.example:9000");
    const { policy, send } = await sandbox(
      "https://relay.example/mcp/inspector/sandbox"
    );
    expect(policy).toBe("frame-ancestors 'self' https://app.example:9000");
    expect(send("https://app.example")).toBe("");
    expect(send("https://app.example:9000")).toContain("<p>Ready</p>");
  });
});
