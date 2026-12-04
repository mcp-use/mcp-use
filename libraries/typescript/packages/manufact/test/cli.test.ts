import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import packageJson from "../package.json" with { type: "json" };
import { type Cli, errorDocument, makeCli } from "./helpers/cli.ts";
import { type FakeCloud, startCloud } from "./helpers/cloud.ts";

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

describe("help and usage", () => {
  test("--help prints help on stdout and exits 0", async () => {
    const result = await cli.run(["--help"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("manufact <command> [options]");
    expect(result.stdout).toContain("deployments");
    expect(result.stderr).toBe("");
  });

  test("`help <command>` is the command's --help", async () => {
    const viaHelp = await cli.run(["help", "deployments", "list"]);
    const viaFlag = await cli.run(["deployments", "list", "--help"]);

    expect(viaHelp.exitCode).toBe(0);
    expect(viaHelp.stdout).toBe(viaFlag.stdout);
    expect(viaHelp.stdout).toContain("--next <CURSOR>");
  });

  test("--help --json describes the command", async () => {
    const result = await cli.run(["deployments", "delete", "--help", "--json"]);

    expect(JSON.parse(result.stdout)).toMatchObject({
      path: "manufact deployments delete",
      arguments: [{ name: "deployment", required: true }],
      options: [{ name: "--yes", short: "-y" }],
    });
  });

  test("--version prints the version", async () => {
    const result = await cli.run(["--version"]);

    expect(result.stdout).toBe(`${packageJson.version}\n`);
  });

  test("an unknown command exits 2 with a suggestion", async () => {
    const result = await cli.run(["deploymnets", "--json"]);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe("");
    expect(errorDocument(result)).toMatchObject({
      status: "error",
      reason: "unknown_command",
      data: { suggestion: "deployments" },
    });
  });

  test("an unknown option exits 2 with a suggestion", async () => {
    const result = await cli.run([
      "deployments",
      "list",
      "--limt",
      "5",
      "--json",
    ]);

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      reason: "unknown_option",
      data: { suggestion: "--limit" },
    });
  });

  test("a missing argument exits 2", async () => {
    const result = await cli.run(["deployments", "inspect", "--json"]);

    expect(result.exitCode).toBe(2);
    expect(errorDocument(result)).toMatchObject({
      status: "action_required",
      reason: "missing_argument",
    });
  });

  test("global options work after the command", async () => {
    cloud.on("GET", "/api/auth/get-session", { body: null });

    const before = await cli.run(["--json", "whoami", "--token", "mcp_flag"]);
    const after = await cli.run(["whoami", "--json", "--token", "mcp_flag"]);

    expect(errorDocument(before)).toMatchObject({ reason: "login_required" });
    expect(errorDocument(after)).toMatchObject({ reason: "login_required" });
    expect(
      cloud
        .requestsTo("GET", "/api/auth/get-session")
        .map((request) => request.apiKey)
    ).toEqual(["mcp_flag", "mcp_flag"]);
  });
});

describe("configuration", () => {
  test("an unreadable login file fails with invalid_config", async () => {
    cli.writeAuth({ apiKey: 42 });

    const result = await cli.run(["whoami", "--json"]);

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({
      reason: "invalid_config",
      next: [{ argv: ["manufact", "login"] }],
    });
  });

  test("an invalid MANUFACT_API_URL fails with invalid_config", async () => {
    const result = await cli.run(["whoami", "--json"], {
      MANUFACT_TOKEN: "mcp_env",
      MANUFACT_API_URL: "ftp://example.com",
    });

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({ reason: "invalid_config" });
  });

  test("an unreachable Cloud fails with network_error", async () => {
    cloud.stop();

    const result = await cli.run(["whoami", "--json"], {
      MANUFACT_TOKEN: "mcp_env",
    });

    expect(result.exitCode).toBe(1);
    expect(errorDocument(result)).toMatchObject({
      reason: "network_error",
      retryable: true,
    });
  });
});
