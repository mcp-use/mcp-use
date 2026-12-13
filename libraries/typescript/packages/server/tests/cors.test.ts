import { describe, expect, it } from "vitest";

import {
  isBufferedResponse,
  markBufferedResponse,
} from "../src/buffered-response.js";
import { composeFetch } from "../src/fetch-app.js";
import { corsFetchMiddleware } from "../src/middleware/cors.js";

describe("corsFetchMiddleware", () => {
  it("answers OPTIONS preflight with configured headers", async () => {
    const fetch = composeFetch(
      async () => new Response("missing"),
      corsFetchMiddleware({
        origin: "https://app.example.com",
      })
    );

    const response = await fetch(
      new Request("http://localhost/mcp", {
        method: "OPTIONS",
        headers: { Origin: "https://app.example.com" },
      })
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.example.com"
    );
    expect(response.headers.get("Access-Control-Allow-Methods")).toContain(
      "POST"
    );
  });

  it("merges CORS headers onto successful responses", async () => {
    const fetch = composeFetch(
      async () => new Response("ok", { status: 200 }),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );

    const response = await fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
      })
    );

    expect(await response.text()).toBe("ok");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.example.com"
    );
  });

  it("preserves the buffered marker across its header-only wrapper", async () => {
    const fetch = composeFetch(
      async () => markBufferedResponse(Response.json({ ok: true })),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );

    const response = await fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
      })
    );

    expect(isBufferedResponse(response)).toBe(true);
  });

  it("does not override responses that already set ACAO", async () => {
    const fetch = composeFetch(
      async () =>
        new Response("oauth", {
          headers: { "Access-Control-Allow-Origin": "*" },
        }),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );

    const response = await fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
      })
    );

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("is a no-op when disabled", async () => {
    const fetch = composeFetch(
      async () => new Response("ok"),
      corsFetchMiddleware({ enabled: false, origin: "https://app.example.com" })
    );

    const response = await fetch(new Request("http://localhost/mcp"));
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("ignores Access-Control-Allow-Origin on the incoming request", async () => {
    const fetch = composeFetch(
      async () => new Response("ok", { status: 200 }),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );

    const preflight = await fetch(
      new Request("http://localhost/mcp", {
        method: "OPTIONS",
        headers: {
          Origin: "https://app.example.com",
          "Access-Control-Allow-Origin": "https://evil.example.com",
        },
      })
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.example.com"
    );

    const response = await fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          Origin: "https://app.example.com",
          "Access-Control-Allow-Origin": "https://evil.example.com",
        },
      })
    );
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.example.com"
    );
  });

  it("appends Origin to an existing Vary response header without overwriting it", async () => {
    const fetch = composeFetch(
      async () =>
        new Response("ok", {
          headers: { Vary: "Accept-Encoding, Authorization" },
        }),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );

    const response = await fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
      })
    );

    const varyTokens = (response.headers.get("Vary") ?? "")
      .split(",")
      .map((t) => t.trim().toLowerCase());
    expect(varyTokens).toContain("accept-encoding");
    expect(varyTokens).toContain("authorization");
    expect(varyTokens).toContain("origin");
  });

  it("does not duplicate Origin or alter Vary: * when already present", async () => {
    const withOrigin = composeFetch(
      async () =>
        new Response("ok", { headers: { Vary: "Accept-Encoding, origin" } }),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );
    const r1 = await withOrigin(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
      })
    );
    expect(r1.headers.get("Vary")).toBe("Accept-Encoding, origin");

    const withStar = composeFetch(
      async () => new Response("ok", { headers: { Vary: "*" } }),
      corsFetchMiddleware({ origin: "https://app.example.com" })
    );
    const r2 = await withStar(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
      })
    );
    expect(r2.headers.get("Vary")).toBe("*");
  });
});
