import { expect } from "vitest";
import { test } from "../helpers/cli-test.js";
import { signIn, SIGNED_IN } from "../helpers/cloud-auth.js";
import { profile, server } from "../helpers/cloud-fixtures.js";

const PROFILES = "/api/v1/organizations/org_1/profiles";
const NEON = {
  email: "test@neon.example",
  name: null,
  issuerHost: "console.neon.tech",
};

test("profiles list returns the organization's profiles", async ({
  cloud,
  cli,
}) => {
  signIn(cloud);
  cloud.on("GET", PROFILES, {
    body: {
      items: [
        profile({
          id: "profile_1",
          label: "Neon test",
          kind: "oauth",
          account: NEON,
          bindings: [
            {
              id: "binding_1",
              serverId: "srv_1",
              serverName: "Weather",
              target: "production",
              branch: null,
            },
          ],
        }),
      ],
    },
  });

  const json = await cli.run(["profiles", "list", "--json"], {
    env: SIGNED_IN,
  });
  expect(json.exitCode).toBe(0);
  expect(json.stderr).toBe("");
  expect(json.json).toMatchObject({
    items: [{ id: "profile_1", label: "Neon test", kind: "oauth" }],
  });

  const human = await cli.run(["profiles", "list"], { env: SIGNED_IN });
  expect(human.exitCode).toBe(0);
  expect(human.stdout).toContain(
    "profile_1  Neon test  test@neon.example (console.neon.tech)  active  Weather"
  );
});

test("profiles create without a terminal creates the profile and prints its sign-in link", async ({
  cloud,
  cli,
}) => {
  signIn(cloud);
  cloud.on("POST", PROFILES, { body: { profileId: "profile_new" } });

  const result = await cli.run(
    [
      "profiles",
      "create",
      "--url",
      "https://mcp.neon.example/mcp",
      "--name",
      "Neon test",
      "--json",
    ],
    { env: SIGNED_IN }
  );

  expect(result.exitCode).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.json).toEqual({
    id: "profile_new",
    name: "Neon test",
    url: "https://mcp.neon.example/mcp",
    status: "pending",
    signInUrl:
      "https://manufact.com/cloud/authenticate/profile/profile_new?org=org_1&url=https%3A%2F%2Fmcp.neon.example%2Fmcp",
    nextSteps: [
      {
        description: "Open the link and sign in, then check the profile",
        command: "mcp-use profiles list --json",
      },
    ],
  });
  expect(cloud.requestsTo("POST", PROFILES)).toMatchObject([
    { body: { label: "Neon test" } },
  ]);
  // It did not wait for the sign-in.
  expect(cloud.requestsTo("GET", PROFILES)).toEqual([]);
});

test("profiles create --bearer and --header store a static profile at once", async ({
  cloud,
  cli,
}) => {
  signIn(cloud);
  cloud.on("POST", PROFILES, { body: { profileId: "profile_static" } });
  cloud.on("GET", PROFILES, {
    body: {
      items: [
        profile({ id: "profile_static", label: "CI token", kind: "static" }),
      ],
    },
  });

  const result = await cli.run(
    [
      "profiles",
      "create",
      "--bearer",
      "secret-token",
      "-H",
      "X-Tenant: acme",
      "--header",
      "X-Region:eu",
      "-H",
      "__proto__: kept",
      "--name",
      "CI token",
      "--json",
    ],
    { env: SIGNED_IN }
  );

  expect(result.exitCode).toBe(0);
  expect(result.json).toMatchObject({
    id: "profile_static",
    label: "CI token",
    kind: "static",
  });
  expect(cloud.requestsTo("POST", PROFILES)).toMatchObject([
    {
      body: {
        label: "CI token",
        bearer: { token: "secret-token" },
        // JSON.parse keeps __proto__ as an own key; an object literal would drop it.
        headers: JSON.parse(
          '{"X-Tenant":"acme","X-Region":"eu","__proto__":"kept"}'
        ),
      },
    },
  ]);
});

test("profiles create --server signs in to that server's MCP URL", async ({
  cloud,
  cli,
}) => {
  signIn(cloud);
  cloud.on("GET", "/api/v1/servers/weather", {
    body: server({
      id: "srv_1",
      slug: "weather",
      mcpUrl: "https://weather.run.mcp-use.com/mcp",
    }),
  });
  cloud.on("POST", PROFILES, { body: { profileId: "profile_new" } });

  const result = await cli.run(
    ["profiles", "create", "--server", "weather", "--json"],
    { env: SIGNED_IN }
  );

  expect(result.exitCode).toBe(0);
  expect(result.json).toMatchObject({
    url: "https://weather.run.mcp-use.com/mcp",
    signInUrl:
      "https://manufact.com/cloud/authenticate/profile/profile_new?org=org_1&url=https%3A%2F%2Fweather.run.mcp-use.com%2Fmcp",
  });
});

test.for([
  [["--url", "http://mcp.neon.example/mcp"], "usage_error"],
  [
    ["--bearer", "token", "--url", "https://mcp.neon.example/mcp"],
    "usage_error",
  ],
  [["-H", "no-separator"], "usage_error"],
  [["-H", "X-Key: a", "-H", "x-key: b"], "usage_error"],
  [[], "profile_target_required"],
] as const)(
  "profiles create %j is a usage error and creates nothing",
  async ([args, code], { cloud, cli }) => {
    signIn(cloud);
    const result = await cli.run(["profiles", "create", ...args, "--json"], {
      env: SIGNED_IN,
    });

    expect(result.exitCode).toBe(2);
    expect(result.json).toMatchObject({ error: { code } });
    expect(cloud.requestsTo("POST", PROFILES)).toEqual([]);
  }
);

test("profiles rm needs --yes without a terminal, then deletes the profile", async ({
  cloud,
  cli,
}) => {
  signIn(cloud);
  cloud.on("DELETE", `${PROFILES}/profile_1`, { status: 204 });

  const refused = await cli.run(["profiles", "rm", "profile_1", "--json"], {
    env: SIGNED_IN,
  });
  expect(refused.exitCode).toBe(2);
  expect(refused.json).toMatchObject({ error: { code: "usage_error" } });
  expect(cloud.requestsTo("DELETE", `${PROFILES}/profile_1`)).toEqual([]);

  const deleted = await cli.run(
    ["profiles", "rm", "profile_1", "--yes", "--json"],
    { env: SIGNED_IN }
  );
  expect(deleted.exitCode).toBe(0);
  expect(deleted.json).toEqual({ id: "profile_1", deleted: true });
  expect(cloud.requestsTo("DELETE", `${PROFILES}/profile_1`)).toHaveLength(1);
});
