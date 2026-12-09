import { afterEach, describe, expect, it, vi } from "vitest";

import * as anthropic from "../providers/anthropic.js";
import * as google from "../providers/google.js";
import type { ProviderConfig, ProviderName } from "../types.js";

function stubFetch(body: unknown, stream: boolean) {
  const fetchMock = vi.fn().mockResolvedValue(
    stream
      ? new Response("", {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        })
      : new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function config(provider: ProviderName, baseUrl?: string): ProviderConfig {
  return {
    provider,
    model: "test-model",
    apiKey: "test-key",
    ...(baseUrl === undefined ? {} : { baseUrl }),
    extraHeaders: { "X-Gateway-Auth": "gateway-token" },
    credentials: "include",
  };
}

const messages = [{ role: "user" as const, content: "hi" }];

describe("Anthropic and Google endpoint configuration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("anthropic", () => {
    it("sends chat() to baseUrl with extraHeaders and credentials", async () => {
      const fetchMock = stubFetch({ content: [] }, false);

      await anthropic.chat({
        config: config("anthropic", "https://gateway.example.com/anthropic/"),
        messages,
      });

      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://gateway.example.com/anthropic/v1/messages");
      expect(init.credentials).toBe("include");
      expect(init.headers).toMatchObject({
        "X-Gateway-Auth": "gateway-token",
        "x-api-key": "test-key",
        "anthropic-version": "2023-06-01",
      });
    });

    it("sends streamChat() to baseUrl with extraHeaders and credentials", async () => {
      const fetchMock = stubFetch(undefined, true);

      for await (const _event of anthropic.streamChat({
        config: config("anthropic", "https://gateway.example.com/anthropic"),
        messages,
      })) {
        // drain
      }

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://gateway.example.com/anthropic/v1/messages");
      expect(init.credentials).toBe("include");
      expect(init.headers).toMatchObject({
        "X-Gateway-Auth": "gateway-token",
        "x-api-key": "test-key",
      });
    });

    it("keeps the public endpoint and the API key when no baseUrl is set", async () => {
      const fetchMock = stubFetch({ content: [] }, false);

      await anthropic.chat({
        config: {
          ...config("anthropic"),
          extraHeaders: { "x-api-key": "overridden" },
        },
        messages,
      });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://api.anthropic.com/v1/messages");
      expect(init.headers).toMatchObject({ "x-api-key": "test-key" });
    });
  });

  describe("google", () => {
    it("sends chat() to baseUrl with extraHeaders and credentials", async () => {
      const fetchMock = stubFetch({ candidates: [] }, false);

      await google.chat({
        config: config("google", "https://gateway.example.com/google/"),
        messages,
      });

      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(
        "https://gateway.example.com/google/v1beta/models/test-model:generateContent?key=test-key"
      );
      expect(init.credentials).toBe("include");
      expect(init.headers).toMatchObject({
        "Content-Type": "application/json",
        "X-Gateway-Auth": "gateway-token",
      });
    });

    it("sends streamChat() to baseUrl with extraHeaders and credentials", async () => {
      const fetchMock = stubFetch(undefined, true);

      for await (const _event of google.streamChat({
        config: config("google", "https://gateway.example.com/google"),
        messages,
      })) {
        // drain
      }

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(
        "https://gateway.example.com/google/v1beta/models/test-model:streamGenerateContent?alt=sse&key=test-key"
      );
      expect(init.credentials).toBe("include");
      expect(init.headers).toMatchObject({ "X-Gateway-Auth": "gateway-token" });
    });

    it("keeps the public endpoint when no baseUrl is set", async () => {
      const fetchMock = stubFetch({ candidates: [] }, false);

      await google.chat({ config: config("google"), messages });

      const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent?key=test-key"
      );
    });
  });
});
