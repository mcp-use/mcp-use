import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { describe, expect, it, onTestFinished } from "vitest";
import { HttpConnector } from "../../../src/transport/http.js";

type HttpConnectorOptions = NonNullable<
  ConstructorParameters<typeof HttpConnector>[1]
>;

/**
 * A legacy MCP server on loopback that records the Authorization header of
 * every request and only accepts one exact bearer token.
 */
async function connectWith(
  opts: HttpConnectorOptions,
  acceptedAuthorization: string
): Promise<{ connected: boolean; authorizations: string[] }> {
  const authorizations: string[] = [];

  async function handle(request: IncomingMessage, response: ServerResponse) {
    authorizations.push(request.headers.authorization ?? "");
    if (request.headers.authorization !== acceptedAuthorization) {
      response.writeHead(401).end();
      return;
    }
    if (request.method !== "POST") {
      response.writeHead(405).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const message = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (message.method === "initialize") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: message.id,
          result: {
            protocolVersion: "2025-11-25",
            capabilities: {},
            serverInfo: { name: "auth-header-fixture", version: "1.0.0" },
          },
        })
      );
      return;
    }
    response.writeHead(202).end();
  }

  const server = createServer((request, response) => {
    void handle(request, response).catch((error: Error) =>
      response.destroy(error)
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No fixture port");

  const connector = new HttpConnector(`http://127.0.0.1:${address.port}/mcp`, {
    protocolNegotiation: "legacy",
    timeout: 5000,
    detectMixedAuth: false,
    ...opts,
  });
  onTestFinished(async () => {
    try {
      await connector.disconnect();
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });

  let connected = true;
  try {
    await connector.connect();
  } catch {
    connected = false;
  }
  return { connected, authorizations };
}

describe("HttpConnector authToken with a custom Authorization header", () => {
  it.each(["authorization", "AUTHORIZATION", "AuThOrIzAtIoN"])(
    "sends only the authToken when headers has %s",
    async (headerName) => {
      const result = await connectWith(
        {
          headers: { [headerName]: "Bearer old-token" },
          authToken: "new-token",
        },
        "Bearer new-token"
      );

      expect(result.connected).toBe(true);
      expect(result.authorizations.length).toBeGreaterThan(0);
      expect(new Set(result.authorizations)).toEqual(
        new Set(["Bearer new-token"])
      );
    },
    10_000
  );

  it("sends a custom authorization header as-is when no authToken is set", async () => {
    const result = await connectWith(
      { headers: { authorization: "Bearer old-token" } },
      "Bearer old-token"
    );

    expect(result.connected).toBe(true);
    expect(new Set(result.authorizations)).toEqual(
      new Set(["Bearer old-token"])
    );
  }, 10_000);
});
