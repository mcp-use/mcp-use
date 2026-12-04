/**
 * `mcp-use profiles`: the organization's sign-in profiles, which `evals run`
 * and `checklist run` use with `--profile <id>`.
 *
 * `create --bearer` / `--header` stores static credentials right away.
 * `create --url` makes an empty profile, then hands the user a dashboard link where
 * they sign in to the MCP server with OAuth. Cloud runs that consent only for
 * a signed-in browser session, never for an API key, so the CLI cannot finish
 * it itself. In a terminal it waits until the profile holds the connection;
 * with --json or without a terminal it prints the link and exits.
 */
import { cloudWebUrl } from "../cloud-api.js";
import { connectCloud } from "../api/client.js";
import { cloudHelp } from "../help.js";
import { projectServer } from "../options.js";
import { parseCommandArgs, runCommand } from "../../core/command.js";
import { CommandError, UsageError } from "../../core/errors.js";
import { age, fields, plain, table } from "../../core/format.js";
import { openBrowser } from "../../core/open-browser.js";
import { withProgress } from "../../core/progress.js";
import { confirm } from "../../core/prompt.js";

const COMMANDS = ["list", "create", "rm"];
const USAGE = "mcp-use profiles <list|create|rm> [options]";

const POLL_INTERVAL_MS = 2000;

/**
 * Overrides the poll interval, in milliseconds. Tests set it so polling
 * doesn't sleep; it isn't meant for everyday use.
 */
const POLL_INTERVAL_VARIABLE = "MCP_USE_POLL_INTERVAL_MS";

type CloudConnection = Awaited<ReturnType<typeof connectCloud>>;
type Profile = Awaited<ReturnType<typeof listProfiles>>[number];

/** Run `mcp-use profiles`. */
export async function runProfiles(argv: readonly string[]): Promise<number> {
  const operation = argv[0] === "remove" ? "rm" : argv[0];
  const help = cloudHelp("profiles", argv);
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(help);
    return 0;
  }
  return runCommand(argv, help, async (output) => {
    if (!COMMANDS.includes(operation ?? ""))
      throw new UsageError(`Usage: ${USAGE}`);
    const rest = argv.slice(1);
    if (operation === "list") {
      const { values } = parseCommandArgs(rest, {
        options: { org: { type: "string" }, json: { type: "boolean" } },
        positionals: 0,
        usage: "mcp-use profiles list [--org <id-or-slug>] [--json]",
      });
      const cloud = await connectCloud({
        organization: values.org ?? process.env["MANUFACT_ORG"],
      });
      const profiles = await listProfiles(cloud);
      output.result(
        { items: profiles },
        profiles.length
          ? table(
              ["ID", "NAME", "ACCOUNT", "STATUS", "SERVERS", "CONNECTED"],
              profiles.map((profile) => [
                profile.id,
                profile.label ?? "",
                accountOf(profile),
                statusOf(profile),
                profile.bindings
                  .map((binding) => binding.serverName ?? binding.serverId)
                  .join(", "),
                profile.kind === "none" ? "" : age(profile.connectedAt),
              ])
            )
          : "No profiles. Create one with: mcp-use profiles create --url <mcp-url>"
      );
      return;
    }
    if (operation === "rm") {
      const { values, positionals } = parseCommandArgs(rest, {
        options: {
          org: { type: "string" },
          yes: { type: "boolean" },
          json: { type: "boolean" },
        },
        positionals: 1,
        usage:
          "mcp-use profiles rm <profile-id> [--org <id-or-slug>] [--yes] [--json]",
      });
      const profileId = positionals[0]!;
      if (
        !(await confirm(
          `Delete profile ${profileId}? Runs that pass it with --profile will fail.`,
          { yes: values.yes === true, json: output.json }
        ))
      )
        throw new CommandError("cancelled", "Profile not deleted.");
      const cloud = await connectCloud({
        organization: values.org ?? process.env["MANUFACT_ORG"],
      });
      await cloud.call(
        cloud.client.DELETE("/api/v1/organizations/{id}/profiles/{profileId}", {
          params: { path: { id: cloud.organization.id, profileId } },
        }),
        { notFound: { code: "profile_not_found" } }
      );
      output.result(
        { id: profileId, deleted: true },
        `✓ Deleted profile ${profileId}`
      );
      return;
    }

    const { values } = parseCommandArgs(rest, {
      options: {
        url: { type: "string" },
        server: { type: "string" },
        name: { type: "string" },
        org: { type: "string" },
        path: { type: "string" },
        bearer: { type: "string" },
        header: { type: "string", short: "H", multiple: true },
        "no-open": { type: "boolean" },
        json: { type: "boolean" },
      },
      positionals: 0,
      usage:
        "mcp-use profiles create [--url <mcp-url> | --server <id-or-slug> | --bearer <token> | --header <name:value>] [--name <name>] [--json]",
    });
    const isStatic =
      values.bearer !== undefined || (values.header ?? []).length > 0;
    if (isStatic && (values.url !== undefined || values.server !== undefined))
      throw new UsageError(
        "Pass --bearer or --header for a static profile, or --url or --server to sign in with OAuth, not both."
      );
    if (values.url !== undefined && values.server !== undefined)
      throw new UsageError("Pass --url or --server, not both.");
    const name = values.name?.trim();
    if (name !== undefined && (name === "" || name.length > 120))
      throw new UsageError("Pass --name with 1 to 120 characters.");

    if (isStatic) {
      const bearer = values.bearer?.trim();
      if (bearer !== undefined && (bearer === "" || bearer.length > 8192))
        throw new UsageError(
          "Pass --bearer with a token of 1 to 8192 characters."
        );
      const headers = parseHeaders(values.header ?? []);
      const cloud = await connectCloud({
        organization: values.org ?? process.env["MANUFACT_ORG"],
      });
      const { profileId } = await cloud.call(
        cloud.client.POST("/api/v1/organizations/{id}/profiles", {
          params: { path: { id: cloud.organization.id } },
          body: {
            label: name ?? null,
            ...(bearer !== undefined ? { bearer: { token: bearer } } : {}),
            ...(Object.keys(headers).length > 0 ? { headers } : {}),
          },
        })
      );
      const profile = (await listProfiles(cloud)).find(
        (item) => item.id === profileId
      );
      if (profile === undefined)
        throw new CommandError(
          "profile_not_found",
          `Profile ${profileId} was deleted right after it was created.`
        );
      output.result(profile, ready(profile));
      return;
    }

    let cloud: CloudConnection;
    let target: string;
    if (values.url !== undefined) {
      target = httpsUrl(values.url);
      cloud = await connectCloud({
        organization: values.org ?? process.env["MANUFACT_ORG"],
      });
    } else {
      const project = await projectServer(values).catch((error: unknown) => {
        if (error instanceof UsageError && error.code === "project_not_linked")
          throw new UsageError(
            "Pass --url <mcp-url> for the server to sign in to, or --server <id-or-slug> for a Cloud server.",
            {
              code: "profile_target_required",
              nextSteps: [
                {
                  description: "Create a profile for an MCP server URL",
                  command:
                    "mcp-use profiles create --url https://mcp.example.com/mcp",
                },
              ],
            }
          );
        throw error;
      });
      cloud = project.cloud;
      if (!project.details.mcpUrl)
        throw new CommandError(
          "server_url_unavailable",
          `${plain(project.details.name)} has no MCP URL yet. Deploy it first, or pass --url.`
        );
      target = httpsUrl(project.details.mcpUrl);
    }

    const { profileId } = await cloud.call(
      cloud.client.POST("/api/v1/organizations/{id}/profiles", {
        params: { path: { id: cloud.organization.id } },
        body: { label: name ?? null },
      })
    );
    const signInUrl = signInLink(cloud.organization.id, profileId, target);
    if (output.json || !interactive()) {
      output.result(
        {
          id: profileId,
          name: name ?? null,
          url: target,
          status: "pending",
          signInUrl,
          nextSteps: [
            {
              description: "Open the link and sign in, then check the profile",
              command: "mcp-use profiles list --json",
            },
          ],
        },
        `Created profile ${profileId}. Open this link and sign in:\n  ${signInUrl}`
      );
      return;
    }

    process.stderr.write(
      `Sign in to ${plain(new URL(target).host)} to finish the profile:\n\n  ${signInUrl}\n\nCtrl-C stops waiting; the link keeps working.\n\n`
    );
    if (values["no-open"] !== true) openBrowser(signInUrl);
    const profile = await withProgress(
      "Waiting for you to sign in in the browser",
      false,
      () => waitForConnection(cloud, profileId)
    );
    output.result({ ...profile, url: target }, ready(profile));
  });
}

function ready(profile: Profile): string {
  return `✓ Profile ready\n${fields([
    ["ID", profile.id],
    ["Name", profile.label],
    ["Account", accountOf(profile)],
    ["Status", statusOf(profile)],
  ])}\n\nUse it with: mcp-use evals run --profile ${profile.id}`;
}

/** `Name: value` pairs, as `mcp-use client -H` takes them. */
function parseHeaders(values: readonly string[]): Record<string, string> {
  if (values.length > 50)
    throw new UsageError("Pass at most 50 --header options.");
  // A Map, so a name such as __proto__ is kept like any other.
  const headers = new Map<string, string>();
  const seen = new Set<string>();
  for (const value of values) {
    const separator = value.indexOf(":");
    const headerName = value.slice(0, separator).trim();
    if (separator <= 0 || headerName === "" || headerName.length > 255)
      throw new UsageError('Pass each --header as "Name: value".');
    if (seen.has(headerName.toLowerCase()))
      throw new UsageError(
        `Pass each --header name once; ${headerName} repeats.`
      );
    seen.add(headerName.toLowerCase());
    headers.set(headerName, value.slice(separator + 1).trim());
  }
  return Object.fromEntries(headers);
}

/** The organization's profiles, as the list endpoint returns them. */
async function listProfiles(cloud: CloudConnection) {
  const { items } = await cloud.call(
    cloud.client.GET("/api/v1/organizations/{id}/profiles", {
      params: { path: { id: cloud.organization.id } },
    })
  );
  return items;
}

/** Poll until the empty profile holds a connection (Ctrl-C stops). */
async function waitForConnection(
  cloud: CloudConnection,
  profileId: string
): Promise<Profile> {
  const interval = pollIntervalMs();
  for (let first = true; ; first = false) {
    if (!first) await new Promise((done) => setTimeout(done, interval));
    const profile = (await listProfiles(cloud)).find(
      (item) => item.id === profileId
    );
    if (profile === undefined)
      throw new CommandError(
        "profile_not_found",
        `Profile ${profileId} was deleted before sign-in finished.`
      );
    if (profile.kind !== "none") return profile;
  }
}

/** The dashboard page that runs the OAuth consent for this profile. */
function signInLink(
  organizationId: string,
  profileId: string,
  url: string
): string {
  const link = new URL(
    `/cloud/authenticate/profile/${encodeURIComponent(profileId)}`,
    cloudWebUrl()
  );
  link.searchParams.set("org", organizationId);
  link.searchParams.set("url", url);
  return link.href;
}

function httpsUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new UsageError(
      "Pass --url as an https MCP URL, like https://mcp.example.com/mcp."
    );
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hash)
    throw new UsageError(
      "Pass --url as an https MCP URL without credentials or a #fragment."
    );
  return url.href;
}

function accountOf(profile: Profile): string {
  if (profile.kind === "static") return "static credentials";
  if (!profile.account) return "";
  const { email, name, issuerHost } = profile.account;
  return `${email ?? name ?? "signed in"} (${issuerHost})`;
}

function statusOf(profile: Profile): string {
  if (profile.kind === "none") return "not signed in";
  return profile.status.replaceAll("_", " ");
}

function interactive(): boolean {
  return process.stdout.isTTY === true && process.stdin.isTTY === true;
}

function pollIntervalMs(): number {
  const raw = Number(process.env[POLL_INTERVAL_VARIABLE]);
  return Number.isFinite(raw) && raw >= 0 ? raw : POLL_INTERVAL_MS;
}
