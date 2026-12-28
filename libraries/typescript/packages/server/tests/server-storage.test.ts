import { afterEach, describe, expect, it, vi } from "vitest";
import { MCPServer } from "../src/index.js";
import { github, oauthProxy } from "../src/oauth/index.js";
import type { OAuthProxyStorage } from "../src/oauth/storage.js";

const MCP_URL = "https://mcp.example.test/mcp";

/** A shared store that lists the keys it holds. */
function recordingStorage() {
  const values = new Map<string, string>();
  const storage: OAuthProxyStorage = {
    get: async (key) => values.get(key),
    set: async (key, value) => void values.set(key, value),
    delete: async (key) => void values.delete(key),
    take: async (key) => {
      const value = values.get(key);
      values.delete(key);
      return value;
    },
    add: async (key, value) => {
      if (values.has(key)) return false;
      values.set(key, value);
      return true;
    },
  };
  return { storage, keys: () => [...values.keys()] };
}

function proxyServer(
  own?: OAuthProxyStorage,
  shared?: OAuthProxyStorage
): MCPServer<unknown> {
  return new MCPServer<unknown>({
    name: "storage",
    version: "1.0.0",
    ...(shared !== undefined && { storage: shared }),
    oauth: oauthProxy({
      resource: MCP_URL,
      upstream: github({ clientId: "id", clientSecret: "secret" }),
      secret: "a-test-secret-that-is-at-least-32-characters",
      ...(own !== undefined && { storage: own }),
    }),
  });
}

function register(server: MCPServer<unknown>): Promise<Response> {
  return server.fetch(
    new Request(`${MCP_URL}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Test",
        redirect_uris: ["http://localhost:1234/callback"],
      }),
    })
  );
}

describe("server storage option", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is where oauthProxy keeps its state by default", async () => {
    const shared = recordingStorage();
    const response = await register(proxyServer(undefined, shared.storage));
    expect(response.status).toBe(201);
    expect(shared.keys()).toEqual([expect.stringContaining(":client:")]);
  });

  it("gives way to oauthProxy's own storage", async () => {
    const shared = recordingStorage();
    const own = recordingStorage();
    const response = await register(proxyServer(own.storage, shared.storage));
    expect(response.status).toBe(201);
    expect(own.keys()).toEqual([expect.stringContaining(":client:")]);
    expect(shared.keys()).toEqual([]);
  });

  it("leaves oauthProxy without a store refused outside localhost", async () => {
    await expect(register(proxyServer())).rejects.toThrow("needs storage");
  });

  it("rejects a store with missing methods when the server is created", () => {
    expect(() => proxyServer(undefined, {} as never)).toThrow(
      "storage must implement get()"
    );
  });
});
