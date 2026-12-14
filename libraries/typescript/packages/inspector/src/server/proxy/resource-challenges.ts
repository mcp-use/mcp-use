const TTL_MS = 60_000;
const MAX_CHALLENGES = 100;

// Parse complete auth-params so a quoted error description or a different
// scheme cannot supply the metadata URL. Only the first challenge is used,
// matching the browser SDK.
function advertisedUrl(response: Response): URL | undefined {
  const header = response.headers.get("www-authenticate");
  if (!header) return;
  const scheme = /^(?:Bearer|DPoP)\s+/i.exec(header);
  if (!scheme) return;
  const param =
    /([\w.-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s,]+))\s*(?:,\s*|$)/y;
  param.lastIndex = scheme[0].length;
  let match;
  while ((match = param.exec(header))) {
    if (match[1].toLowerCase() === "resource_metadata") {
      return URL.parse(match[2] ?? match[3]) ?? undefined;
    }
  }
}

/** Per Inspector mount. Never accept a challenge supplied by the browser. */
export class ResourceChallenges {
  private readonly entries = new Map<string, { url: URL; expires: number }>();

  observe(server: URL, response: Response): void {
    if (response.status !== 401) return;
    this.entries.delete(server.href);
    const url = advertisedUrl(response);
    if (!url) return;
    if (this.entries.size >= MAX_CHALLENGES) {
      this.entries.delete(this.entries.keys().next().value!);
    }
    this.entries.set(server.href, { url, expires: Date.now() + TTL_MS });
  }

  async resolve(server: URL, timeoutMs: number): Promise<URL | undefined> {
    const cached = this.entries.get(server.href);
    if (cached && cached.expires > Date.now()) return cached.url;

    this.entries.delete(server.href);

    // Another replica may have handled the original MCP request. Probe the
    // validated server without forwarding credentials or replaying a POST.
    try {
      const response = await fetch(server, {
        headers: { Accept: "text/event-stream" },
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      void response.body?.cancel().catch(() => {});
      this.observe(server, response);
      return this.entries.get(server.href)?.url;
    } catch {
      // Servers without GET support can still use standard discovery.
      return undefined;
    }
  }
}
