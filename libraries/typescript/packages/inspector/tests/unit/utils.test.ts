import { createServer, type Server } from "node:net";
import { networkInterfaces } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import {
  findAvailablePort,
  formatErrorDiagnostic,
} from "../../src/server/utils.js";

const hasIPv6Loopback = Object.values(networkInterfaces())
  .flat()
  .some((address) => address?.address === "::1");

describe("findAvailablePort", () => {
  const servers: Server[] = [];

  /** Hold an OS-assigned port on `host` (Node's default address when omitted). */
  async function holdPort(host?: string): Promise<number> {
    const server = createServer();
    servers.push(server);
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, host, resolve);
    });
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected a TCP address");
    }
    return address.port;
  }

  const release = (server: Server) =>
    new Promise<void>((resolve) => server.close(() => resolve()));

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(release));
  });

  it("returns the start port once nothing is listening on it", async () => {
    const port = await holdPort("127.0.0.1");
    await release(servers.pop() as Server);

    expect(await findAvailablePort(port, "127.0.0.1")).toBe(port);
  });

  // A loopback bind can succeed next to a listener on another address, and
  // `localhost:<port>` may then reach that listener instead of the Inspector.
  it.each([
    ["the same address", "127.0.0.1"],
    ["the IPv4 wildcard", "0.0.0.0"],
    ["every interface", undefined],
  ])("skips a port another server holds on %s", async (_label, heldOn) => {
    const port = await holdPort(heldOn);

    expect(await findAvailablePort(port, "127.0.0.1")).toBeGreaterThan(port);
  });

  it.skipIf(!hasIPv6Loopback)(
    "skips a port another server holds on the IPv6 loopback",
    async () => {
      const port = await holdPort("::1");

      expect(await findAvailablePort(port, "127.0.0.1")).toBeGreaterThan(port);
    }
  );

  it("skips a port held on loopback when listening on every interface", async () => {
    const port = await holdPort("127.0.0.1");

    expect(await findAvailablePort(port)).toBeGreaterThan(port);
  });
});

describe("formatErrorDiagnostic", () => {
  it("keeps the safe error type and system code without logging the message", () => {
    const error = Object.assign(
      new TypeError(
        "secret origin https://private.example.com?token=do-not-log"
      ),
      { code: "EADDRINUSE" }
    );

    expect(formatErrorDiagnostic(error)).toBe("TypeError (EADDRINUSE)");
  });

  it("rejects user-controlled names and codes", () => {
    const error = Object.assign(new Error("secret"), {
      name: "Error: Bearer secret",
      code: "bad code with secret",
    });

    expect(formatErrorDiagnostic(error)).toBe("Error");
    expect(formatErrorDiagnostic("Bearer secret")).toBe(
      "UnknownError (string)"
    );
  });
});
