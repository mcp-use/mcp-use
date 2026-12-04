import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type Cli, errorDocument, makeCli } from "./helpers/cli.ts";
import {
  ACME,
  deployment,
  type FakeCloud,
  GLOBEX,
  SERVER,
  startCloud,
} from "./helpers/cloud.ts";

let cloud: FakeCloud;
let cli: Cli;

const TOKEN = { MANUFACT_TOKEN: "mcp_env" };
const ID = "3f4693ad-22eb-40f3-87f5-77db64e9dd47";
const OTHER = "71a45eb4-d8fd-4270-b959-a7a8bc378bfe";

beforeEach(() => {
  cloud = startCloud();
  cli = makeCli(cloud);
  cloud.on("GET", "/api/v1/organizations", {
    body: { organizations: [ACME, GLOBEX] },
  });
  cloud.on("GET", `/api/v1/servers/${SERVER.id}`, { body: SERVER });
  cloud.on("GET", "/api/v1/servers/acme-web", { body: SERVER });
});

afterEach(() => {
  cloud.stop();
  cli.cleanup();
});

describe("deployments list", () => {
  test("needs an organization in non-interactive mode when there are several", async () => {
    const result = await cli.run(["deployments", "list", "--json"], TOKEN);

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      status: "action_required",
      reason: "missing_org",
      next: [{ argv: ["manufact", "deployments", "list", "--org", "<ORG>"] }],
    });
    expect(cloud.requestsTo("GET", "/api/v1/deployments")).toHaveLength(0);
  });

  test("prints the organization's deployments as tab-separated rows when piped", async () => {
    cloud.on("GET", "/api/v1/deployments", {
      body: {
        items: [
          deployment({ id: ID }),
          deployment({
            id: OTHER,
            status: "failed",
            isProductionDeployment: false,
            gitBranch: "fix-auth",
            createdAt: "2026-03-04T09:00:00.000Z",
            buildStartedAt: null,
            buildCompletedAt: null,
          }),
        ],
        total: 2,
        limit: 20,
        skip: 0,
      },
    });

    const result = await cli.run(
      ["deployments", "list", "--org", "acme"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe(
      [
        "Created\tID\tServer\tEnvironment\tStatus\tBranch\tDuration",
        `2026-03-05T10:00:00.000Z\t${ID}\tacme-web\tProduction\tRunning\tmain\t41s`,
        `2026-03-04T09:00:00.000Z\t${OTHER}\tacme-web\tPreview\tFailed\tfix-auth\t`,
        "",
      ].join("\n")
    );
    expect(cloud.requestsTo("GET", "/api/v1/deployments")[0]?.query).toEqual({
      organizationId: ACME.id,
      limit: "20",
      skip: "0",
    });
  });

  test("pages with a cursor that keeps the organization and server", async () => {
    cloud.on("GET", "/api/v1/deployments", (request) => ({
      body: {
        items: [deployment({ id: request.query["skip"] === "0" ? ID : OTHER })],
        total: 2,
        limit: 1,
        skip: Number(request.query["skip"]),
      },
    }));

    const first = await cli.run(
      [
        "deployments",
        "list",
        "--org",
        "acme",
        "--server",
        "acme-web",
        "-n",
        "1",
        "--json",
      ],
      TOKEN
    );
    const firstPage = JSON.parse(first.stdout) as {
      pagination: { next: string };
    };
    expect(firstPage).toMatchObject({
      deployments: [{ id: ID, serverSlug: "acme-web" }],
    });

    const second = await cli.run(
      [
        "deployments",
        "list",
        "-n",
        "1",
        "--next",
        firstPage.pagination.next,
        "--json",
      ],
      TOKEN
    );

    expect(second.exitCode).toBe(0);
    expect(JSON.parse(second.stdout)).toMatchObject({
      deployments: [{ id: OTHER }],
      pagination: { next: null },
    });
    expect(cloud.requestsTo("GET", "/api/v1/deployments")[1]?.query).toEqual({
      organizationId: ACME.id,
      serverId: SERVER.id,
      limit: "1",
      skip: "1",
    });
  });

  test("rejects a cursor for another organization", async () => {
    const cursor = Buffer.from(
      JSON.stringify({ skip: 20, org: ACME.id })
    ).toString("base64url");

    const result = await cli.run(
      ["deployments", "list", "--next", cursor, "--org", "globex", "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      reason: "invalid_arguments",
    });
    expect(cloud.requestsTo("GET", "/api/v1/deployments")).toHaveLength(0);
  });

  test("pages internally to reach --limit", async () => {
    cloud.on("GET", "/api/v1/deployments", (request) => ({
      body: {
        items: Array.from(
          { length: Number(request.query["limit"]) },
          (_, index) =>
            deployment({
              id: `00000000-0000-4000-8000-${String(Number(request.query["skip"]) + index).padStart(12, "0")}`,
            })
        ),
        total: 500,
        limit: Number(request.query["limit"]),
        skip: Number(request.query["skip"]),
      },
    }));

    const result = await cli.run(
      ["deployments", "list", "--org", "acme", "-n", "150", "--json"],
      TOKEN
    );

    expect(
      (JSON.parse(result.stdout) as { deployments: Array<unknown> }).deployments
    ).toHaveLength(150);
    expect(
      cloud
        .requestsTo("GET", "/api/v1/deployments")
        .map((request) => request.query["limit"])
    ).toEqual(["100", "50"]);
  });

  test("prints only the header for an empty organization when piped", async () => {
    cloud.on("GET", "/api/v1/deployments", {
      body: { items: [], total: 0, limit: 20, skip: 0 },
    });

    const result = await cli.run(
      ["deployments", "list", "--org", "acme"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe(
      "Created\tID\tServer\tEnvironment\tStatus\tBranch\tDuration\n"
    );
  });

  test("retries a read when Cloud is briefly unavailable", async () => {
    cloud.on("GET", "/api/v1/deployments", (_, previous) =>
      previous === 0
        ? { status: 503, body: { error: "unavailable" } }
        : { body: { items: [], total: 0, limit: 20, skip: 0 } }
    );

    const result = await cli.run(
      ["deployments", "list", "--org", "acme", "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(cloud.requestsTo("GET", "/api/v1/deployments")).toHaveLength(2);
  });
});

describe("deployments inspect", () => {
  test("fails with not_found for an unknown deployment", async () => {
    const result = await cli.run(
      ["deployments", "inspect", ID, "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({ reason: "not_found" });
  });

  test("rejects an ID that isn't a UUID before sending anything", async () => {
    const result = await cli.run(
      ["deployments", "inspect", "dep_1", "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      reason: "invalid_arguments",
    });
    expect(cloud.requests).toHaveLength(0);
  });

  test("--wait polls until the deployment is running", async () => {
    cloud.on("GET", `/api/v1/deployments/${ID}`, (_, previous) => ({
      body: deployment({
        id: ID,
        status: previous < 2 ? "building" : "running",
      }),
    }));

    const result = await cli.run(
      ["deployments", "inspect", ID, "--wait", "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      deployment: { id: ID, status: "running" },
    });
    expect(cloud.requestsTo("GET", `/api/v1/deployments/${ID}`)).toHaveLength(
      3
    );
  });

  test("--wait exits 1 with build_failed when the build fails", async () => {
    cloud.on("GET", `/api/v1/deployments/${ID}`, (_, previous) => ({
      body: deployment({
        id: ID,
        status: previous === 0 ? "building" : "failed",
        error: "npm run build exited 1",
      }),
    }));

    const result = await cli.run(
      ["deployments", "inspect", ID, "--wait", "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(errorDocument(result)).toMatchObject({ reason: "build_failed" });
  });

  test("without --wait, a failed deployment is a result", async () => {
    cloud.on("GET", `/api/v1/deployments/${ID}`, {
      body: deployment({ id: ID, status: "failed" }),
    });

    const result = await cli.run(
      ["deployments", "inspect", ID, "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      deployment: { status: "failed", active: false },
    });
  });
});

describe("deployments promote", () => {
  test("promotes the deployment and prints its ID", async () => {
    cloud.on("GET", `/api/v1/deployments/${ID}`, {
      body: deployment({ id: ID, isProductionDeployment: false }),
    });
    cloud.on("POST", `/api/v1/deployments/${ID}/activate`, {
      body: deployment({ id: ID }),
    });

    const result = await cli.run(["deployments", "promote", ID], TOKEN);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe(`${ID}\n`);
    expect(
      cloud.requestsTo("POST", `/api/v1/deployments/${ID}/activate`)
    ).toHaveLength(1);
  });

  test("is unchanged, and sends no promote, for the active deployment", async () => {
    cloud.on("GET", `/api/v1/servers/${SERVER.id}`, {
      body: { ...SERVER, activeDeploymentId: ID },
    });
    cloud.on("GET", `/api/v1/deployments/${ID}`, {
      body: deployment({ id: ID }),
    });

    const result = await cli.run(
      ["deployments", "promote", ID, "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ outcome: "unchanged" });
    expect(
      cloud.requestsTo("POST", `/api/v1/deployments/${ID}/activate`)
    ).toHaveLength(0);
  });

  test("reports an unknown outcome, without retrying, when Cloud fails mid-promote", async () => {
    cloud.on("GET", `/api/v1/deployments/${ID}`, {
      body: deployment({ id: ID }),
    });
    cloud.on("POST", `/api/v1/deployments/${ID}/activate`, {
      status: 502,
      body: { error: "bad gateway" },
    });

    const result = await cli.run(
      ["deployments", "promote", ID, "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({
      reason: "unknown_outcome",
      next: [{ argv: ["manufact", "deployments", "inspect", ID] }],
    });
    expect(
      cloud.requestsTo("POST", `/api/v1/deployments/${ID}/activate`)
    ).toHaveLength(1);
  });
});

describe("deployments delete", () => {
  beforeEach(() => {
    cloud.on("GET", `/api/v1/deployments/${ID}`, {
      body: deployment({ id: ID }),
    });
    cloud.on("DELETE", `/api/v1/deployments/${ID}`, {
      body: { success: true },
    });
  });

  test("needs --yes in non-interactive mode, and deletes nothing without it", async () => {
    const result = await cli.run(
      ["deployments", "delete", ID, "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      status: "action_required",
      reason: "confirmation_required",
      userActionRequired: true,
      next: [{ argv: ["manufact", "deployments", "delete", ID, "--yes"] }],
    });
    expect(
      cloud.requestsTo("DELETE", `/api/v1/deployments/${ID}`)
    ).toHaveLength(0);
  });

  test("deletes with --yes", async () => {
    const result = await cli.run(
      ["deployments", "delete", ID, "--yes", "--json"],
      TOKEN
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      deployment: { id: ID },
      outcome: "deleted",
    });
    expect(
      cloud.requestsTo("DELETE", `/api/v1/deployments/${ID}`)
    ).toHaveLength(1);
  });
});
