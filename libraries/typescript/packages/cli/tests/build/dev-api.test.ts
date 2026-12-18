/**
 * Unit tests for dev-only inspector API route interception.
 */
import { describe, expect, it, vi } from "vitest";

import { createDevApiHandler } from "../../src/toolchain/dev-api.js";
import type { TunnelManager } from "@mcp-use/tunnel";

function fakeTunnel(initialUrl: string | null = null): {
  manager: TunnelManager;
  setUrl: (url: string | null) => void;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
} {
  let url = initialUrl;
  const start = vi.fn(async () => {
    url = "https://happy-cat.local.mcp-use.run";
    return { url, subdomain: "happy-cat" };
  });
  const stop = vi.fn(async () => {
    url = null;
  });
  const manager: TunnelManager = {
    start,
    stop,
    status: () => ({ url }),
  };
  return {
    manager,
    setUrl: (next) => {
      url = next;
    },
    start,
    stop,
  };
}

describe("createDevApiHandler", () => {
  const basePath = "/mcp";
  const port = 4242;
  const origin = "http://127.0.0.1:4242";

  it("returns dev info with fromCli and no tunnel by default", async () => {
    const tunnel = fakeTunnel();
    const handler = createDevApiHandler(
      { getBasePath: () => basePath, port, tunnel: tunnel.manager },
      async () => new Response("fallback", { status: 418 })
    );

    const res = await handler(
      new Request(`${origin}${basePath}/inspector/api/dev/info`)
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      mcpUrl: null,
      port,
      fromCli: true,
      tunnelUrl: null,
    });
  });

  it("includes tunnel URLs in dev info when a tunnel is active", async () => {
    const tunnel = fakeTunnel("https://happy-cat.local.mcp-use.run");
    const handler = createDevApiHandler(
      { getBasePath: () => basePath, port, tunnel: tunnel.manager },
      async () => new Response("fallback")
    );

    const res = await handler(
      new Request(`${origin}${basePath}/inspector/api/dev/info`)
    );
    await expect(res.json()).resolves.toEqual({
      mcpUrl: "https://happy-cat.local.mcp-use.run/mcp",
      port,
      fromCli: true,
      tunnelUrl: "https://happy-cat.local.mcp-use.run",
    });
  });

  it("starts the tunnel via POST start-tunnel without restarting", async () => {
    const tunnel = fakeTunnel();
    const handler = createDevApiHandler(
      { getBasePath: () => basePath, port, tunnel: tunnel.manager },
      async () => new Response("fallback")
    );

    const res = await handler(
      new Request(`${origin}${basePath}/inspector/api/dev/start-tunnel`, {
        method: "POST",
      })
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, restarting: false });
    expect(tunnel.start).toHaveBeenCalledWith(port);
  });

  it("calls onTunnelStarted after start-tunnel succeeds, not after a failure", async () => {
    const tunnel = fakeTunnel();
    const started: string[] = [];
    const handler = createDevApiHandler(
      {
        getBasePath: () => basePath,
        port,
        tunnel: tunnel.manager,
        onTunnelStarted: () => started.push("started"),
      },
      async () => new Response("fallback")
    );
    const start = () =>
      handler(
        new Request(`${origin}${basePath}/inspector/api/dev/start-tunnel`, {
          method: "POST",
        })
      );

    tunnel.start.mockRejectedValueOnce(new Error("tunnel setup timed out"));
    expect((await start()).status).toBe(500);
    expect(started).toEqual([]);

    expect((await start()).status).toBe(200);
    expect(started).toEqual(["started"]);
  });

  it("stops the tunnel via POST stop-tunnel", async () => {
    const tunnel = fakeTunnel("https://happy-cat.local.mcp-use.run");
    const handler = createDevApiHandler(
      { getBasePath: () => basePath, port, tunnel: tunnel.manager },
      async () => new Response("fallback")
    );

    const res = await handler(
      new Request(`${origin}${basePath}/inspector/api/dev/stop-tunnel`, {
        method: "POST",
      })
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(tunnel.stop).toHaveBeenCalled();
  });

  it("serves dev routes when basePath is the root", async () => {
    // assertServerConfig accepts basePath "/", and naive interpolation would
    // build "//inspector/api/dev/info", which no client requests.
    const tunnel = fakeTunnel();
    const handler = createDevApiHandler(
      { getBasePath: () => "/", port, tunnel: tunnel.manager },
      async () => new Response("fallback", { status: 418 })
    );

    const res = await handler(new Request(`${origin}/inspector/api/dev/info`));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ fromCli: true });
  });

  it("delegates non-matching paths to the fallback handler", async () => {
    const tunnel = fakeTunnel();
    const fallback = vi.fn(async () => new Response("mcp"));
    const handler = createDevApiHandler(
      { getBasePath: () => basePath, port, tunnel: tunnel.manager },
      fallback
    );

    const res = await handler(new Request(`${origin}${basePath}`));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("mcp");
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("does not match similar paths with extra segments", async () => {
    const tunnel = fakeTunnel();
    const fallback = vi.fn(async () => new Response("ok"));
    const handler = createDevApiHandler(
      { getBasePath: () => basePath, port, tunnel: tunnel.manager },
      fallback
    );

    await handler(
      new Request(`${origin}${basePath}/inspector/api/dev/info/extra`)
    );
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("uses the current base path from getBasePath on each request", async () => {
    const tunnel = fakeTunnel();
    let currentBasePath = "/mcp";
    const handler = createDevApiHandler(
      {
        getBasePath: () => currentBasePath,
        port,
        tunnel: tunnel.manager,
      },
      async () => new Response("fallback")
    );

    const before = await handler(
      new Request(`${origin}/api/inspector/api/dev/info`)
    );
    expect(await before.text()).toBe("fallback");

    currentBasePath = "/api";
    const after = await handler(
      new Request(`${origin}/api/inspector/api/dev/info`)
    );
    expect(await after.json()).toMatchObject({ fromCli: true });
  });

  describe("cross-origin requests", () => {
    it("refuses to start a tunnel for another origin", async () => {
      const tunnel = fakeTunnel();
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        async () => new Response("fallback")
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/dev/start-tunnel`, {
          method: "POST",
          headers: { Origin: "https://evil.example" },
        })
      );
      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toEqual({
        error: "Cross-origin request not allowed",
      });
      expect(tunnel.start).not.toHaveBeenCalled();
    });

    it("refuses to stop a tunnel for another origin", async () => {
      const tunnel = fakeTunnel("https://happy-cat.local.mcp-use.run");
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        async () => new Response("fallback")
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/dev/stop-tunnel`, {
          method: "POST",
          headers: { Origin: "http://localhost:5173" },
        })
      );
      expect(res.status).toBe(403);
      expect(tunnel.stop).not.toHaveBeenCalled();
    });

    it("refuses a cross-site request that sends no Origin", async () => {
      const tunnel = fakeTunnel();
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        async () => new Response("fallback")
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/dev/info`, {
          headers: { "Sec-Fetch-Site": "cross-site" },
        })
      );
      expect(res.status).toBe(403);
    });

    it("blocks other Inspector API routes before an older Inspector sees them", async () => {
      const tunnel = fakeTunnel();
      const fallback = vi.fn(async () => new Response("proxied"));
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        fallback
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/proxy/mcp`, {
          method: "POST",
          headers: {
            Origin: "https://evil.example",
            "X-Target-URL": "http://127.0.0.1:9911/secret",
          },
        })
      );
      expect(res.status).toBe(403);
      expect(fallback).not.toHaveBeenCalled();
    });

    it("starts a tunnel for the dev server's own origin", async () => {
      const tunnel = fakeTunnel();
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        async () => new Response("fallback")
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/dev/start-tunnel`, {
          method: "POST",
          headers: { Origin: origin, "Sec-Fetch-Site": "same-origin" },
        })
      );
      expect(res.status).toBe(200);
      expect(tunnel.start).toHaveBeenCalledWith(port);
    });

    it("accepts the public origin a port forwarder reports", async () => {
      const tunnel = fakeTunnel();
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        async () => new Response("fallback")
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/dev/info`, {
          headers: {
            Origin: "https://dev-box.example.com",
            "X-Forwarded-Host": "dev-box.example.com",
            "X-Forwarded-Proto": "https",
          },
        })
      );
      expect(res.status).toBe(200);
    });

    it("passes webhook deliveries from any origin to the events inbox", async () => {
      const tunnel = fakeTunnel();
      const fallback = vi.fn(async () => new Response("delivered"));
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        fallback
      );

      const res = await handler(
        new Request(`${origin}${basePath}/inspector/api/events/hooks/inbox-1`, {
          method: "POST",
          headers: { Origin: "https://remote-server.example" },
        })
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("delivered");
    });

    it("does not treat a nested path under the webhook inbox as a delivery", async () => {
      const tunnel = fakeTunnel();
      const fallback = vi.fn(async () => new Response("delivered"));
      const handler = createDevApiHandler(
        { getBasePath: () => basePath, port, tunnel: tunnel.manager },
        fallback
      );

      const res = await handler(
        new Request(
          `${origin}${basePath}/inspector/api/events/hooks/inbox-1/manage`,
          {
            method: "POST",
            headers: { Origin: "https://evil.example" },
          }
        )
      );
      expect(res.status).toBe(403);
      expect(fallback).not.toHaveBeenCalled();
    });
  });
});
