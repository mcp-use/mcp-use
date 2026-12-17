import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountInspector } from "../../src/server/middleware";
import {
  createStandaloneInspectorApp,
  resolveStandaloneAllowLoopback,
  resolveStandaloneHost,
} from "../../src/server/standalone-app";

const PUBLIC_TARGET = "https://93.184.216.34/mcp";
const PROXY = "http://localhost:3000/mcp/inspector/api/proxy";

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

describe("Inspector API rejects cross-origin browser requests", () => {
  const inspector = () => mountInspector({ basePath: "/mcp" });

  it("rejects a foreign Origin without contacting the target", async () => {
    const response = await inspector()(
      proxyPost({ Origin: "https://attacker.example" })
    );
    expect(response.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("proxies a request from the Inspector's own origin", async () => {
    const response = await inspector()(
      proxyPost({ Origin: "http://localhost:3000" })
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("upstream-ok");
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("rejects a foreign preflight and grants no CORS", async () => {
    const response = await inspector()(
      new Request(PROXY, {
        method: "OPTIONS",
        headers: {
          Origin: "https://attacker.example",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "x-target-url",
        },
      })
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("rejects Origin: null from sandboxed frames", async () => {
    const response = await inspector()(proxyPost({ Origin: "null" }));
    expect(response.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("rejects another localhost port as a different origin", async () => {
    const response = await inspector()(
      proxyPost({ Origin: "http://localhost:5173" })
    );
    expect(response.status).toBe(403);
  });

  it.each([
    ["cross-site", 403],
    ["same-site", 403],
    ["same-origin", 200],
    ["none", 200],
  ])("without Origin, Sec-Fetch-Site %s gets %i", async (fetchSite, status) => {
    const response = await inspector()(
      proxyPost({ "Sec-Fetch-Site": fetchSite })
    );
    expect(response.status).toBe(status);
  });

  it("serves non-browser clients that send neither header", async () => {
    const response = await inspector()(proxyPost({}));
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("accepts the https page origin behind a TLS-terminating proxy", async () => {
    const response = await mountInspector({ basePath: "/mcp" })(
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

  it("allows and reflects an explicitly allowed cross-origin caller", async () => {
    const handler = mountInspector({
      basePath: "/mcp",
      oauthProxyAllowedOrigins: ["https://app.example.com"],
    });
    const preflight = await handler(
      new Request(PROXY, {
        method: "OPTIONS",
        headers: {
          Origin: "https://app.example.com",
          "Access-Control-Request-Method": "POST",
        },
      })
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.example.com"
    );

    const response = await handler(
      proxyPost({ Origin: "https://app.example.com" })
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.example.com"
    );
  });

  it("serves every origin only when explicitly configured with *", async () => {
    const handler = mountInspector({
      basePath: "/mcp",
      oauthProxyAllowedOrigins: ["*"],
    });
    const response = await handler(
      proxyPost({ Origin: "https://any-app.example" })
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://any-app.example"
    );
  });

  it("guards the OAuth BFF and events inbox too", async () => {
    const handler = inspector();
    const oauth = await handler(
      new Request(
        "http://localhost:3000/mcp/inspector/api/oauth/metadata?serverUrl=x",
        { headers: { "Sec-Fetch-Site": "cross-site" } }
      )
    );
    expect(oauth.status).toBe(403);

    const foreignInbox = await handler(
      new Request("http://localhost:3000/mcp/inspector/api/events/inboxes", {
        method: "POST",
        headers: { Origin: "https://attacker.example" },
      })
    );
    expect(foreignInbox.status).toBe(403);

    const ownInbox = await handler(
      new Request("http://localhost:3000/mcp/inspector/api/events/inboxes", {
        method: "POST",
        headers: { Origin: "http://localhost:3000" },
      })
    );
    expect(ownInbox.status).not.toBe(403);
  });

  it("still accepts webhook deliveries from servers", async () => {
    const response = await inspector()(
      new Request(
        "http://localhost:3000/mcp/inspector/api/events/hooks/unknown-inbox",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }
      )
    );
    // Reaches the inbox handler: an unknown inbox is gone, not forbidden.
    expect(response.status).toBe(410);
  });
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
      "0.0.0.0"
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
