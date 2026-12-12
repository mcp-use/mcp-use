import { createServer } from "node:http";
import { describe, expect, it, onTestFinished } from "vitest";
import { HttpConnector } from "../../../src/transport/http.js";

async function fixture() {
  const seen: Array<string | undefined> = [];
  const server = createServer(async (request, response) => {
    seen.push(request.headers.authorization);
    if (request.method !== "POST") {
      response.writeHead(request.method === "GET" ? 405 : 200).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const message = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (message.method !== "initialize") {
      response.writeHead(202).end();
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          protocolVersion: "2025-11-25",
          capabilities: {},
          serverInfo: { name: "auth-fixture", version: "1.0.0" },
        },
      })
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No fixture port");
  return { url: `http://127.0.0.1:${address.port}/mcp`, seen };
}

describe("authToken with a custom Authorization header", () => {
  it.each(["authorization", "AUTHORIZATION", "AuthoriZation"])(
    "replaces a header spelled %s",
    async (name) => {
      const { url, seen } = await fixture();
      const connector = new HttpConnector(url, {
        headers: { [name]: "Bearer old-token" },
        authToken: "new-token",
        protocolNegotiation: "legacy",
      });
      onTestFinished(() => connector.disconnect());

      await connector.connect();

      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen)).toEqual(new Set(["Bearer new-token"]));
    }
  );
});
