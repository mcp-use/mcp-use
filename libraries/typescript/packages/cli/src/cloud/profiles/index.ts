/**
 * `mcp-use profiles`: the organization's sign-in profiles, which `evals run`
 * and `checklist run` use with `--profile <id>`.
 *
 * `create` makes an empty profile, then hands the user a dashboard link where
 * they sign in to the MCP server with OAuth. Cloud runs that consent only for
 * a signed-in browser session, never for an API key, so the CLI cannot finish
 * it itself: it waits for the profile to hold the connection instead.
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

/** Consent attempts expire after ten minutes; leave a little slack. */
const DEFAULT_TIMEOUT_SECONDS = 15 * 60;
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
        wait: { type: "boolean" },
        timeout: { type: "string" },
        "no-open": { type: "boolean" },
        json: { type: "boolean" },
      },
      positionals: 0,
      usage:
        "mcp-use profiles create [--url <mcp-url> | --server <id-or-slug>] [--name <name>] [--wait] [--json]",
    });
    if (values.url !== undefined && values.server !== undefined)
      throw new UsageError("Pass --url or --server, not both.");
    const name = values.name?.trim();
    if (name !== undefined && (name === "" || name.length > 120))
      throw new UsageError("Pass --name with 1 to 120 characters.");
    const timeoutSeconds = seconds(values.timeout);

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
    const waiting = values.wait === true || !(output.json || !interactive());
    if (!waiting) {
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

    // Always on stderr, also with --json: it is the only way to finish sign-in.
    process.stderr.write(
      `Sign in to ${plain(new URL(target).host)} to finish the profile:\n\n  ${signInUrl}\n\n`
    );
    if (values["no-open"] !== true && !output.json && interactive())
      openBrowser(signInUrl);
    const profile = await withProgress(
      "Waiting for you to sign in in the browser",
      output.json,
      () => waitForConnection(cloud, profileId, timeoutSeconds)
    );
    output.result(
      { ...profile, url: target },
      `✓ Profile ready\n${fields([
        ["ID", profile.id],
        ["Name", profile.label],
        ["Account", accountOf(profile)],
        ["Status", statusOf(profile)],
      ])}\n\nUse it with: mcp-use evals run --profile ${profile.id}`
    );
  });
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

/**
 * Poll until the empty profile holds an OAuth connection. A profile still
 * empty at the deadline is deleted, so an abandoned sign-in leaves nothing.
 */
async function waitForConnection(
  cloud: CloudConnection,
  profileId: string,
  timeoutSeconds: number
): Promise<Profile> {
  const interval = pollIntervalMs();
  const deadline = Date.now() + timeoutSeconds * 1000;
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
    if (Date.now() >= deadline) {
      const deleted = await cloud
        .call(
          cloud.client.DELETE(
            "/api/v1/organizations/{id}/profiles/{profileId}",
            { params: { path: { id: cloud.organization.id, profileId } } }
          )
        )
        .then(
          () => true,
          () => false
        );
      throw new CommandError(
        "profile_sign_in_timeout",
        deleted
          ? `Sign-in did not finish within ${timeoutSeconds} seconds; the empty profile was deleted.`
          : `Sign-in did not finish within ${timeoutSeconds} seconds, and deleting the empty profile ${profileId} failed.`,
        undefined,
        [
          ...(deleted
            ? []
            : [
                {
                  description: "Delete the empty profile",
                  command: `mcp-use profiles rm ${profileId} --yes`,
                },
              ]),
          {
            description: "Start again",
            command: "mcp-use profiles create --url <mcp-url>",
          },
        ]
      );
    }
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

function seconds(value: string | undefined): number {
  if (value === undefined) return DEFAULT_TIMEOUT_SECONDS;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 3600)
    throw new UsageError("Pass --timeout as seconds between 1 and 3600.");
  return parsed;
}

function accountOf(profile: Profile): string {
  if (profile.kind === "static") return "static headers";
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
