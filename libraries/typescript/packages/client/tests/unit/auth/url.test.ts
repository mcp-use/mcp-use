import { describe, it, expect } from "vitest";
import { sanitizeUrl } from "../../../src/auth/url.js";

describe("sanitizeUrl", () => {
  // Regressions from #2545: the URL must reach the browser exactly as given.
  it.each([
    "http://[::1]:33418/callback",
    "https://example.com/api/tenant%201/callback",
    "https://example.com/api/tenant%25201/callback",
  ])("leaves %s unchanged", (url) => {
    expect(sanitizeUrl(url)).toBe(url);
  });

  it("rejects hostnames containing invalid or suspicious characters", () => {
    expect(() => sanitizeUrl("https://exam ple.com")).toThrow(
      /Invalid url to pass to open/
    );
    expect(() => sanitizeUrl("https://[invalid-ipv6]")).toThrow(
      /Invalid url to pass to open/
    );
  });

  it("rejects non-http/https protocols", () => {
    // eslint-disable-next-line no-script-url
    expect(() => sanitizeUrl("javascript:alert(1)")).toThrow(
      /Invalid url to pass to open/
    );
    expect(() => sanitizeUrl("file:///etc/passwd")).toThrow(
      /Invalid url to pass to open/
    );
    expect(() => sanitizeUrl("data:text/html,<h1>hi</h1>")).toThrow(
      /Invalid url to pass to open/
    );
    expect(() => sanitizeUrl("ftp://example.com/resource")).toThrow(
      /Invalid url to pass to open/
    );
  });

  it("rejects completely malformed URLs", () => {
    expect(() => sanitizeUrl("not-a-url")).toThrow(
      /Invalid url to pass to open/
    );
    expect(() => sanitizeUrl("")).toThrow(/Invalid url to pass to open/);
  });
});
