import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type Cli, errorDocument, makeCli } from "./helpers/cli.ts";
import { ACME, type FakeCloud, GLOBEX, startCloud } from "./helpers/cloud.ts";

let cloud: FakeCloud;
let cli: Cli;

beforeEach(() => {
  cloud = startCloud();
  cli = makeCli(cloud);
  cloud.on("GET", "/api/v1/organizations", {
    body: { organizations: [ACME, GLOBEX] },
  });
});

afterEach(() => {
  cloud.stop();
  cli.cleanup();
});

describe("orgs list", () => {
  test("prints a tab-separated table when piped", async () => {
    const result = await cli.run(["orgs", "list"], {
      MANUFACT_TOKEN: "mcp_env",
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe(
      [
        "Slug\tName\tRole\tID",
        `acme\tAcme Inc\towner\t${ACME.id}`,
        `globex\tGlobex\towner\t${GLOBEX.id}`,
        "",
      ].join("\n")
    );
  });

  test("marks the current organization with --json", async () => {
    cli.writeAuth({ apiKey: "mcp_stored", keyId: "key_1", orgId: GLOBEX.id });

    const result = await cli.run(["orgs", "list", "--json"]);

    expect(JSON.parse(result.stdout)).toMatchObject({
      organizations: [
        { slug: "acme", current: false },
        { slug: "globex", current: true },
      ],
      pagination: { next: null },
    });
  });
});

describe("orgs switch", () => {
  test("saves the organization as the current one", async () => {
    cli.writeAuth({
      apiKey: "mcp_stored",
      keyId: "key_1",
      orgId: ACME.id,
      orgSlug: "acme",
      orgName: "Acme Inc",
    });

    const result = await cli.run(["orgs", "switch", "globex"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe("globex\n");
    expect(cli.auth()).toEqual({
      apiKey: "mcp_stored",
      keyId: "key_1",
      orgId: GLOBEX.id,
      orgSlug: "globex",
      orgName: "Globex",
    });
  });

  test("reports unchanged for the current organization", async () => {
    cli.writeAuth({ apiKey: "mcp_stored", keyId: "key_1", orgId: ACME.id });

    const result = await cli.run(["orgs", "switch", "acme", "--json"]);

    expect(JSON.parse(result.stdout)).toMatchObject({
      organization: { slug: "acme" },
      outcome: "unchanged",
    });
  });

  test("needs the organization in non-interactive mode", async () => {
    cli.writeAuth({ apiKey: "mcp_stored", keyId: "key_1", orgId: ACME.id });

    const result = await cli.run(["orgs", "switch", "--json"]);

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      status: "action_required",
      reason: "missing_org",
      next: [{ argv: ["manufact", "orgs", "switch", "<ORG>"] }],
      data: { organizations: [{ slug: "acme" }, { slug: "globex" }] },
    });
    expect(cli.auth()?.["orgId"]).toBe(ACME.id);
  });

  test("fails with not_found for an organization the account isn't in", async () => {
    cli.writeAuth({ apiKey: "mcp_stored", keyId: "key_1" });

    const result = await cli.run(["orgs", "switch", "initech", "--json"]);

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({ reason: "not_found" });
  });

  test("refuses to switch for an agent", async () => {
    cli.writeAuth({ apiKey: "mcp_stored", keyId: "key_1", orgId: ACME.id });

    const result = await cli.run(["orgs", "switch", "globex", "--json"], {
      CLAUDECODE: "1",
    });

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      reason: "agent_cannot_switch",
    });
    expect(cli.auth()?.["orgId"]).toBe(ACME.id);
  });
});
