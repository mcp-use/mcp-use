/**
 * A fake Manufact Cloud: a real HTTP server that answers the routes a test
 * sets up and records every request the CLI sends, so tests assert on both.
 */
export interface Received {
  readonly method: string;
  readonly path: string;
  readonly query: Record<string, string>;
  readonly apiKey: string | null;
  readonly authorization: string | null;
  readonly body: unknown;
}

export interface Reply {
  readonly status?: number;
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
}

/** A fixed reply, or one computed from the request and how many came before it. */
export type Handler = Reply | ((request: Received, previous: number) => Reply);

export interface FakeCloud {
  readonly url: string;
  readonly requests: Array<Received>;
  on(method: string, path: string, handler: Handler): void;
  requestsTo(method: string, path: string): Array<Received>;
  stop(): void;
}

export const startCloud = (): FakeCloud => {
  const routes = new Map<string, Handler>();
  const requests: Array<Received> = [];
  const key = (method: string, path: string) => `${method} ${path}`;

  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      const text = await request.text();
      const received: Received = {
        method: request.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        apiKey: request.headers.get("x-api-key"),
        authorization: request.headers.get("authorization"),
        body: text === "" ? null : JSON.parse(text),
      };
      const previous = requests.filter(
        (item) => item.method === received.method && item.path === received.path
      ).length;
      requests.push(received);
      const handler = routes.get(key(received.method, received.path));
      const reply: Reply =
        handler === undefined
          ? { status: 404, body: { error: "Not found" } }
          : typeof handler === "function"
            ? handler(received, previous)
            : handler;
      return Response.json(reply.body ?? null, {
        status: reply.status ?? 200,
        headers: reply.headers ?? {},
      });
    },
  });

  return {
    url: `http://127.0.0.1:${server.port}`,
    requests,
    on: (method, path, handler) => routes.set(key(method, path), handler),
    requestsTo: (method, path) =>
      requests.filter((item) => item.method === method && item.path === path),
    stop: () => server.stop(true),
  };
};

// Fixtures: what Cloud returns, with only the fields the CLI reads.

export const organization = (fields: {
  id: string;
  slug: string;
  name: string;
  role?: string;
}) => ({
  role: "owner",
  ...fields,
});

export const deployment = (
  fields: Partial<Record<string, unknown>> & { id: string }
) => ({
  name: "Deployment #1",
  status: "running",
  error: null,
  serverId: "5d1c7b52-0c7e-4a43-9d5e-7f4b2a7e8c01",
  organizationId: "a1b2c3d4-0000-4000-8000-000000000001",
  isProductionDeployment: true,
  deploymentTrigger: "webhook",
  gitBranch: "main",
  gitCommitSha: "da5a720e18a21a0b4a4167ffe50237be0f9e509c",
  gitCommitMessage: "Add search tool",
  mcpUrl: "https://acme-web.run.example.com/mcp",
  createdAt: "2026-03-05T10:00:00.000Z",
  buildStartedAt: "2026-03-05T10:00:01.000Z",
  buildCompletedAt: "2026-03-05T10:00:42.000Z",
  ...fields,
});

export const ACME = organization({
  id: "a1b2c3d4-0000-4000-8000-000000000001",
  slug: "acme",
  name: "Acme Inc",
});
export const GLOBEX = organization({
  id: "a1b2c3d4-0000-4000-8000-000000000002",
  slug: "globex",
  name: "Globex",
});

export const SERVER = {
  id: "5d1c7b52-0c7e-4a43-9d5e-7f4b2a7e8c01",
  slug: "acme-web",
  name: "Acme Web",
  organizationId: ACME.id,
  activeDeploymentId: null as string | null,
};
