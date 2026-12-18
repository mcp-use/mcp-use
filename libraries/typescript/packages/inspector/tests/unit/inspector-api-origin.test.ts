import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountInspector } from "../../src/server/middleware";
import {
  createStandaloneInspectorApp,
  isLoopbackBindHost,
  resolveStandaloneAllowLoopback,
  resolveStandaloneHost,
  stripBrackets,
} from "../../src/server/standalone-app";

const PUBLIC_TARGET = "https://93.184.216.34/mcp";
const API = "http://localhost:3000/mcp/inspector/api";
const PROXY = `${API}/proxy`;
const INBOXES = `${API}/events/inboxes`;
const APP = "https://app.example.com";

let upstream: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  upstream = vi.fn<typeof fetch>(async () => new Response("upstream-ok"));
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function proxyPost(headers: Record<string, string>, url = PROXY): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Target-URL": PUBLIC_TARGET,
      ...headers,
    },
    body: "{}",
  });
}

function preflight(url: string, origin: string, header: string): Request {
  return new Request(url, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": header,
    },
  });
}

describe("Inspector API browser origins", () => {
  it.each([
    "https://attacker.example",
    "null",
    "http://localhost:5173",
    "https://localhost:3000",
  ])("rejects %s before contacting the target", async (origin) => {
    const response = await mountInspector()(
      proxyPost({ Host: "localhost:3000", Origin: origin })
    );
    expect(response.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("proxies a request from the Inspector's own origin", async () => {
    const response = await mountInspector()(
      proxyPost({ Origin: "http://localhost:3000" })
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("upstream-ok");
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("rejects a foreign preflight and grants no CORS", async () => {
    const response = await mountInspector()(
      preflight(PROXY, "https://attacker.example", "x-target-url")
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it.each([
    ["cross-site", 403],
    ["same-site", 403],
    ["same-origin", 200],
    ["none", 200],
  ])("without Origin, Sec-Fetch-Site %s gets %i", async (fetchSite, status) => {
    const response = await mountInspector()(
      proxyPost({ "Sec-Fetch-Site": fetchSite })
    );
    expect(response.status).toBe(status);
  });

  it("serves non-browser clients that send neither header", async () => {
    const response = await mountInspector()(proxyPost({}));
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("accepts the https page origin behind a TLS-terminating proxy", async () => {
    const response = await mountInspector()(
      proxyPost(
        {
          Host: "inspector.example.com",
          Origin: "https://inspector.example.com",
          "X-Forwarded-Proto": "https",
        },
        "http://inspector.example.com/mcp/inspector/api/proxy"
      )
    );
    expect(response.status).toBe(200);
  });

  it("rejects wildcard configuration", () => {
    expect(() => mountInspector({ allowedOrigins: ["*"] })).toThrow();
  });

  it.each([
    [PROXY, "x-target-url"],
    [INBOXES, "content-type"],
    [`${API}/oauth/proxy`, "authorization"],
  ])("grants an allowed origin preflight on %s", async (url, header) => {
    const handler = mountInspector({ allowedOrigins: [APP] });
    const response = await handler(preflight(url, APP, header));
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(APP);
    expect(
      response.headers
        .get("Access-Control-Allow-Headers")
        ?.toLowerCase()
        .split(",")
    ).toContain(header);
  });

  it("keeps the existing OAuth allowlist option working", async () => {
    const handler = mountInspector({ oauthProxyAllowedOrigins: [APP] });
    const response = await handler(proxyPost({ Origin: APP }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(APP);
  });

  it("allows a configured origin to create and read an inbox", async () => {
    const handler = mountInspector({ allowedOrigins: [APP] });
    const headers = { Origin: APP };
    const created = await handler(
      new Request(INBOXES, { method: "POST", headers })
    );
    expect(created.status).toBe(200);
    expect(created.headers.get("Access-Control-Allow-Origin")).toBe(APP);
    const { id } = await created.json();
    const inbox = await handler(new Request(`${INBOXES}/${id}`, { headers }));
    expect(inbox.status).toBe(200);
    expect(inbox.headers.get("Access-Control-Allow-Origin")).toBe(APP);
  });

  it("guards OAuth metadata and inbox management", async () => {
    const handler = mountInspector();
    const oauth = await handler(
      new Request(`${API}/oauth/metadata?serverUrl=x`, {
        headers: { "Sec-Fetch-Site": "cross-site" },
      })
    );
    expect(oauth.status).toBe(403);

    const inbox = await handler(
      new Request(INBOXES, { method: "POST", headers: { Origin: APP } })
    );
    expect(inbox.status).toBe(403);
  });

  it.each([undefined, "https://sender.example"])(
    "checks the webhook signature regardless of Origin (%s)",
    async (origin) => {
      const handler = mountInspector();
      const created = await handler(
        new Request(INBOXES, {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
        })
      );
      expect(created.status).toBe(200);
      const { path } = await created.json();
      const response = await handler(
        new Request(new URL(path, PROXY), {
          method: "POST",
          headers: origin ? { Origin: origin } : {},
          body: "{}",
        })
      );
      expect(response.status).toBe(401);
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    }
  );
});

describe("loopback target policy", () => {
  it("treats only literal 127/8 addresses as loopback", async () => {
    const handler = mountInspector({
      basePath: "/mcp",
      oauthProxyAllowLoopback: true,
    });
    const dnsName = await handler(
      proxyPost({ "X-Target-URL": "http://127.attacker.example/mcp" })
    );
    expect(dnsName.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();

    const literal = await handler(
      proxyPost({ "X-Target-URL": "http://127.0.0.1:3001/mcp" })
    );
    expect(literal.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});

describe("standalone Inspector", () => {
  const health = (host: string) =>
    new Request(`http://${host}/inspector/health`, { headers: { Host: host } });

  it("rejects a foreign Host when bound to loopback (DNS rebinding)", async () => {
    const app = createStandaloneInspectorApp({
      host: "127.0.0.1",
      allowLoopback: true,
    });
    expect((await app.fetch(health("attacker.example:8080"))).status).toBe(403);
    expect((await app.fetch(health("localhost:8080"))).status).toBe(200);
    expect((await app.fetch(health("127.0.0.1:8080"))).status).toBe(200);
    expect((await app.fetch(health("[::1]:8080"))).status).toBe(200);
  });

  it("validates Host on any 127/8 or bracketed IPv6 loopback bind", async () => {
    for (const host of ["127.0.0.2", "[::1]"]) {
      const app = createStandaloneInspectorApp({ host, allowLoopback: true });
      expect((await app.fetch(health("attacker.example:8080"))).status).toBe(
        403
      );
    }
  });

  it("accepts the bind address itself as the Host", async () => {
    const app = createStandaloneInspectorApp({
      host: "127.0.0.2",
      allowLoopback: true,
    });
    expect((await app.fetch(health("127.0.0.2:8080"))).status).toBe(200);
    expect((await app.fetch(health("localhost:8080"))).status).toBe(200);
  });

  it("classifies listen addresses and strips URL-style brackets", () => {
    expect(isLoopbackBindHost("127.0.0.2")).toBe(true);
    expect(isLoopbackBindHost("[::1]")).toBe(true);
    expect(isLoopbackBindHost("127.example.com")).toBe(false);
    expect(isLoopbackBindHost("192.168.1.20")).toBe(false);
    expect(stripBrackets("[::1]")).toBe("::1");
    expect(stripBrackets("0.0.0.0")).toBe("0.0.0.0");
  });

  it("does not validate Host on a wildcard bind", async () => {
    const app = createStandaloneInspectorApp({
      host: "0.0.0.0",
      allowLoopback: false,
    });
    expect((await app.fetch(health("inspector.example.com"))).status).toBe(200);
  });

  it("sends no wildcard CORS header", async () => {
    const app = createStandaloneInspectorApp({
      host: "127.0.0.1",
      allowLoopback: true,
    });
    const response = await app.fetch(
      new Request("http://localhost:8080/inspector/health", {
        headers: { Host: "localhost:8080", Origin: "https://attacker.example" },
      })
    );
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("binds loopback by default and every interface in production", () => {
    expect(resolveStandaloneHost(undefined, {})).toBe("127.0.0.1");
    expect(resolveStandaloneHost(undefined, { NODE_ENV: "production" })).toBe(
      "::"
    );
    expect(
      resolveStandaloneHost(undefined, { INSPECTOR_HOST: "0.0.0.0" })
    ).toBe("0.0.0.0");
    expect(
      resolveStandaloneHost("127.0.0.1", { INSPECTOR_HOST: "0.0.0.0" })
    ).toBe("127.0.0.1");
  });

  it("allows loopback targets only on a loopback bind outside production", () => {
    expect(resolveStandaloneAllowLoopback("127.0.0.1", {})).toBe(true);
    expect(resolveStandaloneAllowLoopback("0.0.0.0", {})).toBe(false);
    expect(
      resolveStandaloneAllowLoopback("127.0.0.1", { NODE_ENV: "production" })
    ).toBe(false);
    expect(
      resolveStandaloneAllowLoopback("0.0.0.0", {
        INSPECTOR_ALLOW_LOOPBACK: "true",
      })
    ).toBe(true);
  });
});
