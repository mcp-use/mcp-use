import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type Cli, errorDocument, makeCli } from "./helpers/cli.ts";
import { ACME, type FakeCloud, GLOBEX, startCloud } from "./helpers/cloud.ts";

let cloud: FakeCloud;
let cli: Cli;

beforeEach(() => {
  cloud = startCloud();
  cli = makeCli(cloud);
});

afterEach(() => {
  cloud.stop();
  cli.cleanup();
});

const deviceCode = {
  device_code: "device-secret",
  user_code: "WDJB-MJHT",
  verification_uri: "https://cloud.example.com/device",
  verification_uri_complete:
    "https://cloud.example.com/device?user_code=WDJB-MJHT",
  expires_in: 900,
  interval: 5,
};

const account = {
  user: { id: "user_1", email: "ada@example.com", name: "Ada" },
};

/** Cloud approves the code on the second poll, then serves the new key's account. */
const approveLogin = (organizations = [ACME]) => {
  cloud.on("POST", "/api/auth/device/code", { body: deviceCode });
  cloud.on("POST", "/api/auth/device/token", (_, previous) =>
    previous === 0
      ? { status: 400, body: { error: "authorization_pending" } }
      : { body: { access_token: "session-token" } }
  );
  cloud.on("POST", "/api/auth/api-key/create", {
    body: { id: "key_2", key: "mcp_new", name: "manufact CLI" },
  });
  cloud.on("GET", "/api/auth/get-session", { body: account });
  cloud.on("GET", "/api/v1/organizations", { body: { organizations } });
};

describe("login", () => {
  test("stores a new API key created with the approved session", async () => {
    approveLogin();

    const result = await cli.run(["login"]);

    expect(result.exitCode).toBe(0);
    // Piped, a mutation prints its identifier on stdout.
    expect(result.stdout).toBe("ada@example.com\n");
    expect(result.stderr).toContain(
      "https://cloud.example.com/device?user_code=WDJB-MJHT"
    );
    expect(result.stderr).toContain("WDJB-MJHT");
    expect(cloud.requestsTo("POST", "/api/auth/device/token")).toHaveLength(2);
    const [create] = cloud.requestsTo("POST", "/api/auth/api-key/create");
    expect(create?.authorization).toBe("Bearer session-token");
    expect(create?.body).toMatchObject({ prefix: "mcp_" });
    expect(cli.auth()).toEqual({
      apiKey: "mcp_new",
      keyId: "key_2",
      keyName: "manufact CLI",
      orgId: ACME.id,
      orgName: "Acme Inc",
      orgSlug: "acme",
    });
    expect(cli.authMode()).toBe(0o600);
  });

  test("revokes the key the previous login created", async () => {
    approveLogin();
    cli.writeAuth({
      apiKey: "mcp_old",
      keyId: "key_1",
      keyName: "manufact CLI",
    });
    cloud.on("POST", "/api/auth/api-key/delete", { body: { success: true } });

    const result = await cli.run(["login"]);

    expect(result.exitCode).toBe(0);
    const [revoke] = cloud.requestsTo("POST", "/api/auth/api-key/delete");
    expect(revoke?.apiKey).toBe("mcp_old");
    expect(revoke?.body).toEqual({ keyId: "key_1" });
  });

  test("keeps no previous key to revoke on a first login", async () => {
    approveLogin();

    await cli.run(["login"]);

    expect(cloud.requestsTo("POST", "/api/auth/api-key/delete")).toHaveLength(
      0
    );
  });

  test("fails with login_denied and stores nothing when the login is denied", async () => {
    cloud.on("POST", "/api/auth/device/code", { body: deviceCode });
    cloud.on("POST", "/api/auth/device/token", {
      status: 400,
      body: { error: "access_denied" },
    });

    const result = await cli.run(["login", "--non-interactive"]);

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(cli.auth()).toBeUndefined();
    expect(cloud.requestsTo("POST", "/api/auth/api-key/create")).toHaveLength(
      0
    );
  });

  test("--json needs --no-wait to start, and sends nothing without it", async () => {
    approveLogin();

    const result = await cli.run(["login", "--json"]);

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      reason: "invalid_arguments",
    });
    expect(cloud.requests).toHaveLength(0);
  });

  test("--no-wait starts a login that the next login finishes with the same code", async () => {
    approveLogin([ACME, GLOBEX]);

    const started = await cli.run(["login", "--no-wait", "--json"]);

    expect(started.exitCode).toBe(0);
    expect(JSON.parse(started.stdout)).toMatchObject({
      outcome: "started",
      userCode: "WDJB-MJHT",
      verificationUri: "https://cloud.example.com/device?user_code=WDJB-MJHT",
      next: [{ command: "manufact login --json" }],
    });
    expect(cloud.requestsTo("POST", "/api/auth/device/token")).toHaveLength(0);

    const finished = await cli.run(["login", "--json", "--org", "globex"]);

    expect(finished.exitCode).toBe(0);
    expect(JSON.parse(finished.stdout)).toMatchObject({
      outcome: "logged_in",
      user: { email: "ada@example.com" },
      organization: { slug: "globex" },
    });
    expect(cloud.requestsTo("POST", "/api/auth/device/code")).toHaveLength(1);
    expect(
      cloud.requestsTo("POST", "/api/auth/device/token")[0]?.body
    ).toMatchObject({
      device_code: "device-secret",
    });
  });

  test("finishes a login approved since --no-wait without waiting a poll interval first", async () => {
    cloud.on("POST", "/api/auth/device/code", { body: deviceCode });
    cloud.on("POST", "/api/auth/device/token", {
      body: { access_token: "session-token" },
    });
    cloud.on("POST", "/api/auth/api-key/create", {
      body: { id: "key_2", key: "mcp_new", name: "manufact CLI" },
    });
    cloud.on("GET", "/api/auth/get-session", { body: account });
    cloud.on("GET", "/api/v1/organizations", {
      body: { organizations: [ACME] },
    });
    await cli.run(["login", "--no-wait", "--json"]);

    // A poll interval longer than the test timeout: waiting before the
    // first check would time the test out.
    const finished = await cli.run(["login", "--json"], {
      __MANUFACT_POLL_INTERVAL_MS: "60000",
    });

    expect(finished.exitCode).toBe(0);
    expect(JSON.parse(finished.stdout)).toMatchObject({ outcome: "logged_in" });
    expect(cloud.requestsTo("POST", "/api/auth/device/token")).toHaveLength(1);
  });
});

describe("logout", () => {
  test("revokes the CLI's key and deletes the stored login", async () => {
    cli.writeAuth({
      apiKey: "mcp_old",
      keyId: "key_1",
      keyName: "manufact CLI",
      orgId: ACME.id,
    });
    cloud.on("POST", "/api/auth/api-key/delete", { body: { success: true } });

    const result = await cli.run(["logout", "--json"]);

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      outcome: "logged_out",
      apiKey: { status: "revoked" },
      file: { removed: true },
    });
    expect(
      cloud.requestsTo("POST", "/api/auth/api-key/delete")[0]?.apiKey
    ).toBe("mcp_old");
    expect(cli.auth()).toBeUndefined();
  });

  test("deletes the stored login even when Cloud can't revoke the key", async () => {
    cli.writeAuth({ apiKey: "mcp_old", keyId: "key_1" });
    cloud.on("POST", "/api/auth/api-key/delete", {
      status: 500,
      body: { error: "boom" },
    });

    const result = await cli.run(["logout", "--json"]);

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      outcome: "logged_out",
      apiKey: { status: "failed" },
      warnings: [{ reason: "key_not_revoked" }],
    });
    expect(cli.auth()).toBeUndefined();
  });

  test("is a no-op when nobody is logged in", async () => {
    const result = await cli.run(["logout", "--json"]);

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      outcome: "unchanged",
      apiKey: null,
    });
    expect(cloud.requests).toHaveLength(0);
  });
});

describe("whoami", () => {
  test("prints the account for MANUFACT_TOKEN", async () => {
    cloud.on("GET", "/api/auth/get-session", { body: account });
    cloud.on("GET", "/api/v1/organizations", {
      body: { organizations: [ACME] },
    });

    const result = await cli.run(["whoami"], { MANUFACT_TOKEN: "mcp_env" });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("ada@example.com\n");
    expect(cloud.requestsTo("GET", "/api/auth/get-session")[0]?.apiKey).toBe(
      "mcp_env"
    );
  });

  test("says where the credentials came from with --json", async () => {
    cloud.on("GET", "/api/auth/get-session", { body: account });
    cloud.on("GET", "/api/v1/organizations", {
      body: { organizations: [ACME, GLOBEX] },
    });
    cli.writeAuth({ apiKey: "mcp_stored", keyId: "key_1", orgId: GLOBEX.id });

    const result = await cli.run(["whoami", "--json"]);

    expect(JSON.parse(result.stdout)).toEqual({
      user: { id: "user_1", email: "ada@example.com", name: "Ada" },
      organization: { id: GLOBEX.id, slug: "globex", name: "Globex" },
      credentials: {
        source: "stored",
        path: `${cli.home}/.manufact/auth.json`,
      },
    });
  });

  test("fails with login_required when the key is rejected", async () => {
    cloud.on("GET", "/api/auth/get-session", { body: null });

    const result = await cli.run(["whoami", "--json"], {
      MANUFACT_TOKEN: "mcp_revoked",
    });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(errorDocument(result)).toMatchObject({
      status: "action_required",
      reason: "login_required",
    });
  });

  test("fails with login_required without any credentials", async () => {
    const result = await cli.run(["whoami", "--json"]);

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({ reason: "login_required" });
    expect(cloud.requests).toHaveLength(0);
  });
});
