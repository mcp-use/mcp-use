/**
 * `deployments list`, `inspect`, `promote`, and `delete`.
 *
 * Deployments have globally unique IDs, so commands that take one don't need
 * an organization. `list` does: it shows one organization's deployments,
 * newest first, optionally for one server.
 */
import {
  Config,
  DateTime,
  Duration,
  Effect,
  Option,
  Result,
  Schedule,
  Schema,
} from "effect";
import * as Base64Url from "effect/encoding/Base64Url";
import { Command, Flag, Prompt } from "effect/cli";
import type { CloudClient } from "../api/CloudApi.ts";
import type { GetServer200 } from "../api/ManufactApi.gen.ts";
import { Failure, type NextStep, type Row } from "../domain/Failure.ts";
import * as GlobalOptions from "../GlobalOptions.ts";
import { jsonNext, Output, writeResult } from "../services/Output.ts";
import { promptOrCancel } from "../services/Prompts.ts";
import {
  findOrganization,
  type Organization,
  organizationLabel,
  Session,
} from "../services/Session.ts";
import { HelpNotes } from "../ui/Help.ts";
import * as Render from "../ui/Render.ts";
import {
  age,
  compactDuration,
  isoTime,
  localTime,
  parseTime,
  sanitize,
} from "../ui/Text.ts";
import {
  buildDuration,
  type Deployment,
  deploymentArgument,
  environmentLabel,
  inspectStep,
  isTerminalStatus,
  serverFlag,
  serverSlugs,
  styledStatus,
  timeoutFlag,
  yesFlag,
} from "./shared.ts";

/** The most Cloud returns in one request. `--limit` pages past it. */
const PAGE_SIZE = 100;

// ---------------------------------------------------------------------------
// Cursors
// ---------------------------------------------------------------------------

/** What `--next` carries: where the next page starts, and the filters it's for. */
const Cursor = Schema.Struct({
  skip: Schema.Int,
  org: Schema.String,
  server: Schema.optionalKey(Schema.String),
});
type Cursor = typeof Cursor.Type;

const decodeCursorJson = Schema.decodeUnknownOption(
  Schema.fromJsonString(Cursor)
);

const encodeCursor = (cursor: Cursor) =>
  Base64Url.encode(JSON.stringify(cursor));

const decodeCursor = (value: string): Option.Option<Cursor> =>
  Option.flatMap(
    Result.getSuccess(Base64Url.decodeString(value)),
    decodeCursorJson
  );

const nextFlag = Flag.String("next").pipe(
  Flag.withMetavar("CURSOR"),
  Flag.withDescription("Continue from the cursor the previous page printed"),
  Flag.filterMap(
    decodeCursor,
    () => "Pass the cursor printed after the previous page."
  ),
  Flag.optional
);

const limitFlag = Flag.Int("limit").pipe(
  Flag.withAlias("n"),
  Flag.withMetavar("NUMBER"),
  Flag.withDescription("How many deployments to show (default: 20)"),
  Flag.filterMap(
    (value) => (value >= 1 ? Option.some(value) : Option.none()),
    () => "Pass a whole number of at least 1."
  ),
  Flag.withDefault(20)
);

// ---------------------------------------------------------------------------
// Shared lookups
// ---------------------------------------------------------------------------

const notFoundMessage = (id: string) => `Couldn't find deployment ${id}.`;

const getDeployment = (client: CloudClient, id: string) =>
  client.api.getDeployment(id, undefined).pipe(
    client.attempt({
      action: `read deployment ${id}`,
      notFound: notFoundMessage(id),
    })
  );

/** The deployment's server, for its slug and active deployment. Optional: never fails the command. */
const findServer = (client: CloudClient, id: string) =>
  client.api.getServer(id, undefined).pipe(Effect.option);

const serverLabel = (server: Option.Option<GetServer200>, fallback: string) =>
  Option.match(server, {
    onNone: () => fallback,
    onSome: (value) => sanitize(value.slug ?? value.name ?? value.id),
  });

const isActive = (server: Option.Option<GetServer200>, id: string) =>
  Option.exists(server, (value) => value.activeDeploymentId === id);

const pollInterval = Config.option(
  Config.Int("__MANUFACT_POLL_INTERVAL_MS")
).pipe(
  Config.map(
    Option.match({ onNone: () => Duration.seconds(2), onSome: Duration.millis })
  )
);

// ---------------------------------------------------------------------------
// list
// ---------------------------------------------------------------------------

const list = Command.make(
  "list",
  { server: serverFlag, limit: limitFlag, next: nextFlag },
  Effect.fn("deployments.list")(function* ({ server, limit, next }) {
    const output = yield* Output;
    const session = yield* Session;
    const orgFlag = yield* GlobalOptions.Org;
    const client = yield* session.client;

    const usage = (message: string) =>
      new Failure({
        reason: "invalid_arguments",
        message,
        next: [
          {
            instruction: "Start from the first page",
            argv: ["manufact", "deployments", "list"],
          },
        ],
      });

    // The organization: the cursor's, or the usual resolution.
    const resolved = yield* Option.match(next, {
      onNone: () =>
        session
          .organization({
            action: "list deployments",
            argv: [
              "manufact",
              "deployments",
              "list",
              ...(Option.isSome(server) ? ["--server", server.value] : []),
            ],
          })
          .pipe(
            Effect.map((item) => ({
              organization: item.organization,
              // Context shows an organization the user didn't just type or pick.
              inferred: item.source !== "flag" && item.source !== "chosen",
            }))
          ),
      onSome: (cursor) =>
        Effect.gen(function* () {
          const organizations = yield* session.organizations;
          const organization = findOrganization(organizations, cursor.org);
          if (organization === undefined) {
            return yield* usage(
              "This --next cursor is for an organization you can't access anymore."
            );
          }
          if (
            Option.isSome(orgFlag) &&
            findOrganization(organizations, orgFlag.value)?.id !==
              organization.id
          ) {
            return yield* usage(
              `This --next cursor is for organization ${organizationLabel(organization)}, not ${orgFlag.value}.`
            );
          }
          return { organization, inferred: Option.isNone(orgFlag) };
        }),
    });
    const organization: Organization = resolved.organization;
    const orgLabel = organizationLabel(organization);

    // The server filter: `--server`, or the cursor's.
    const resolvedServer = yield* Option.match(server, {
      onNone: () => Effect.succeed(Option.none<GetServer200>()),
      onSome: (selector) =>
        client.api.getServer(selector, undefined).pipe(
          client.attempt({
            action: `read server ${selector}`,
            notFound: `Couldn't find server ${selector} in ${orgLabel}.`,
          }),
          Effect.filterOrFail(
            (found) => found.organizationId === organization.id,
            () =>
              new Failure({
                reason: "not_found",
                message: `Couldn't find server ${selector} in ${orgLabel}.`,
                next: [
                  {
                    instruction: "See this organization's deployments",
                    argv: ["manufact", "deployments", "list"],
                  },
                ],
              })
          ),
          Effect.map(Option.some)
        ),
    });
    const cursorServer = Option.flatMapNullishOr(
      next,
      (cursor) => cursor.server
    );
    if (Option.isSome(next)) {
      const flagServer = Option.map(resolvedServer, (item) => item.id);
      if (
        Option.isSome(flagServer) &&
        Option.getOrUndefined(cursorServer) !== flagServer.value
      ) {
        return yield* usage("This --next cursor is for a different --server.");
      }
    }
    const serverId = Option.orElse(
      Option.map(resolvedServer, (item) => item.id),
      () => cursorServer
    );

    // `--limit` is the total wanted: page until there are enough or no more.
    const start = Option.match(next, {
      onNone: () => 0,
      onSome: (cursor) => cursor.skip,
    });
    const items: Array<Deployment> = [];
    let skip = start;
    let total = Number.POSITIVE_INFINITY;
    while (items.length < limit && skip < total) {
      const page = yield* client.api
        .listDeployments({
          params: {
            organizationId: organization.id,
            ...(Option.isSome(serverId) ? { serverId: serverId.value } : {}),
            limit: Math.min(PAGE_SIZE, limit - items.length),
            skip,
          },
        })
        .pipe(client.attempt({ action: `list deployments in ${orgLabel}` }));
      items.push(...page.items);
      total = page.total;
      skip += page.items.length;
      if (page.items.length === 0) break;
    }
    const cursor =
      skip < total
        ? encodeCursor({
            skip,
            org: organization.id,
            ...(Option.isSome(serverId) ? { server: serverId.value } : {}),
          })
        : null;
    const nextArgv =
      cursor === null
        ? undefined
        : ["manufact", "deployments", "list", "--next", cursor];

    const slugs = Option.isSome(resolvedServer)
      ? new Map([
          [
            resolvedServer.value.id,
            serverLabel(resolvedServer, resolvedServer.value.id),
          ],
        ])
      : yield* serverSlugs(
          client,
          items.map((item) => item.serverId)
        );
    const now = yield* DateTime.now;

    yield* writeResult({
      json: () => ({
        deployments: items.map((item) => ({
          ...item,
          serverSlug: slugs.get(item.serverId) ?? null,
        })),
        pagination: { next: cursor },
      }),
      human: Effect.gen(function* () {
        const tty = output.out.mode.tty;
        const created = (item: Deployment) =>
          Option.match(parseTime(item.createdAt), {
            onNone: () => "",
            onSome: (at) => (tty ? age(at, now) : isoTime(at)),
          });
        const table = Render.table(
          output.out,
          [
            { header: tty ? "Age" : "Created", value: created },
            { header: "ID", value: (item: Deployment) => item.id },
            {
              header: "Server",
              value: (item: Deployment) =>
                slugs.get(item.serverId) ?? item.serverId,
              shrink: true,
            },
            { header: "Environment", value: environmentLabel },
            {
              header: "Status",
              value: (item: Deployment) =>
                styledStatus(output.out, item.status),
            },
            {
              header: "Branch",
              value: (item: Deployment) => sanitize(item.gitBranch ?? ""),
              shrink: true,
            },
            {
              header: "Duration",
              value: (item: Deployment) =>
                Option.getOrElse(buildDuration(item), () => ""),
            },
          ],
          items
        );
        const context: Array<Row> = resolved.inferred
          ? [{ label: "Organization", value: orgLabel }]
          : [];
        if (items.length === 0) {
          if (!tty) yield* output.stdout(table);
          return yield* output.stderr([
            ...Render.rows(output.err, context),
            Render.text(
              output.err,
              start > 0
                ? "No more deployments."
                : Option.isSome(resolvedServer)
                  ? `No deployments of ${serverLabel(resolvedServer, "")} yet.`
                  : `No deployments in ${orgLabel}.`
            ),
          ]);
        }
        if (context.length > 0)
          yield* output.stderr([...Render.rows(output.err, context), ""]);
        yield* output.stdout(table);
        if (nextArgv !== undefined) {
          yield* output.stderr([
            "",
            ...Render.nextSteps(output.err, [
              { instruction: "Next page", argv: nextArgv },
            ]),
          ]);
        }
      }),
    });
  })
).pipe(
  Command.withDescription("List an organization's deployments, newest first"),
  Command.withExamples([
    {
      command: "manufact deployments list",
      description: "The 20 newest deployments in the current organization",
    },
    {
      command: "manufact deployments list --server acme-web -n 50",
      description: "The 50 newest of one server",
    },
  ]),
  Command.annotate(HelpNotes, [
    "Prints a `--next` command when more deployments exist; the cursor keeps the organization and server filter.",
    "Piped output is tab-separated with ISO 8601 times.",
  ])
);

// ---------------------------------------------------------------------------
// inspect
// ---------------------------------------------------------------------------

const detailRows = (
  theme: Render.Theme,
  deployment: Deployment,
  server: Option.Option<GetServer200>,
  now: DateTime.Utc
): Array<Row> => {
  const time = (value: string | null) =>
    Option.map(parseTime(value), (at) =>
      theme.mode.tty ? localTime(at, now) : isoTime(at)
    );
  const commit = [
    deployment.gitCommitSha?.slice(0, 7),
    deployment.gitCommitMessage,
  ]
    .filter(
      (part): part is string =>
        part !== undefined && part !== null && part !== ""
    )
    .map((part) => sanitize(part, 72))
    .join(" ");
  const optional = (label: string, value: Option.Option<string>): Array<Row> =>
    Option.match(value, {
      onNone: () => [],
      onSome: (text) => (text === "" ? [] : [{ label, value: text }]),
    });
  return [
    { label: "Deployment", value: deployment.id },
    { label: "Server", value: serverLabel(server, deployment.serverId) },
    { label: "Status", value: styledStatus(theme, deployment.status) },
    {
      label: "Environment",
      value: `${environmentLabel(deployment)}${isActive(server, deployment.id) ? " (active)" : ""}`,
    },
    { label: "URL", value: sanitize(deployment.mcpUrl) },
    ...optional(
      "Branch",
      Option.map(Option.fromNullishOr(deployment.gitBranch), (text) =>
        sanitize(text)
      )
    ),
    ...optional("Commit", Option.some(commit)),
    ...optional(
      "Trigger",
      Option.map(Option.fromNullishOr(deployment.deploymentTrigger), (text) =>
        sanitize(text)
      )
    ),
    ...optional("Created", time(deployment.createdAt)),
    ...optional("Build time", buildDuration(deployment)),
    ...optional(
      "Error",
      Option.map(Option.fromNullishOr(deployment.error), (text) =>
        sanitize(text)
      )
    ),
  ];
};

const inspect = Command.make(
  "inspect",
  {
    deployment: deploymentArgument,
    wait: Flag.Boolean("wait").pipe(
      Flag.withoutNegation,
      Flag.withDescription(
        "Wait until the deployment is running, stopped, or failed"
      ),
      Flag.withDefault(false)
    ),
    timeout: timeoutFlag("How long --wait waits (default: 10m)"),
  },
  Effect.fn("deployments.inspect")(function* ({
    deployment: id,
    wait,
    timeout,
  }) {
    const output = yield* Output;
    const session = yield* Session;
    const client = yield* session.client;
    const interval = yield* Effect.orDie(pollInterval);

    const first = yield* getDeployment(client, id);
    const server = yield* findServer(client, first.serverId);
    let deployment = first;

    if (wait && !isTerminalStatus(first.status)) {
      const limit = Option.getOrElse(timeout, () => Duration.minutes(10));
      yield* output.info([
        Render.text(
          output.err,
          output.err.faint(
            `Waiting for deployment ${id} (${styledStatus(output.err, first.status)})…`
          )
        ),
      ]);
      deployment = yield* getDeployment(client, id).pipe(
        Effect.delay(interval),
        Effect.repeat({
          schedule: Schedule.spaced(interval),
          until: (item) => isTerminalStatus(item.status),
        }),
        Effect.timeoutOrElse({
          duration: limit,
          orElse: () =>
            Effect.fail(
              new Failure({
                reason: "timeout",
                message: `Stopped waiting after ${compactDuration(Duration.toMillis(limit))}. Deployment ${id} isn't finished.`,
                rows: [{ label: "Deployment", value: id }],
                next: [
                  {
                    instruction: "Keep waiting",
                    argv: ["manufact", "deployments", "inspect", id, "--wait"],
                  },
                ],
              })
            ),
        })
      );
    }

    if (wait && deployment.status === "failed") {
      return yield* new Failure({
        reason: "build_failed",
        message: `Deployment ${id} failed.`,
        ...(deployment.error !== null
          ? { details: [sanitize(deployment.error)] }
          : {}),
        rows: [
          { label: "Server", value: serverLabel(server, deployment.serverId) },
          { label: "Deployment", value: id },
        ],
        data: { deployment },
      });
    }

    const now = yield* DateTime.now;
    yield* writeResult({
      json: () => ({
        deployment: { ...deployment, active: isActive(server, deployment.id) },
      }),
      human: output.stdout(
        Render.rows(output.out, detailRows(output.out, deployment, server, now))
      ),
    });
  })
).pipe(
  Command.withDescription("Show a deployment's status and details"),
  Command.withExamples([
    {
      command:
        "manufact deployments inspect 3f4693ad-22eb-40f3-87f5-77db64e9dd47",
    },
    {
      command:
        "manufact deployments inspect 3f4693ad-22eb-40f3-87f5-77db64e9dd47 --wait",
      description: "Wait for a build to finish; exits 1 if it fails",
    },
  ]),
  Command.annotate(HelpNotes, [
    "--wait checks every 2s and exits 1 with build_failed when the deployment fails.",
  ])
);

// ---------------------------------------------------------------------------
// promote
// ---------------------------------------------------------------------------

const promote = Command.make(
  "promote",
  { deployment: deploymentArgument },
  Effect.fn("deployments.promote")(function* ({ deployment: id }) {
    const output = yield* Output;
    const session = yield* Session;
    const client = yield* session.client;

    const deployment = yield* getDeployment(client, id);
    const server = yield* findServer(client, deployment.serverId);
    const label = serverLabel(server, deployment.serverId);
    const inspectNext: NextStep = inspectStep(id);

    if (isActive(server, id)) {
      return yield* writeResult({
        json: () => ({ deployment, outcome: "unchanged" }),
        human: Effect.gen(function* () {
          yield* output.stderr([
            Render.text(
              output.err,
              `Deployment ${id} is already the active deployment of ${label}.`
            ),
          ]);
          yield* output.identifier(id);
        }),
      });
    }

    const previous = Option.flatMapNullishOr(
      server,
      (value) => value.activeDeploymentId
    );
    const promoted = yield* client.api.promoteDeployment(id, undefined).pipe(
      client.attempt({
        action: `promote deployment ${id}`,
        notFound: notFoundMessage(id),
        outcome: `deployment ${id} was promoted`,
        inspect: inspectNext,
        rows: [
          { label: "Server", value: label },
          { label: "Deployment", value: id },
        ],
      })
    );

    yield* writeResult({
      json: () => ({
        deployment: promoted,
        outcome: "promoted",
        ...(Option.isSome(previous)
          ? { replaced: { id: previous.value } }
          : {}),
        next: jsonNext([inspectNext]),
      }),
      human: Effect.gen(function* () {
        yield* output.stderr([
          Render.receipt(output.err, "Promoted", id),
          Render.production(
            output.err,
            "Production",
            sanitize(promoted.mcpUrl)
          ),
          ...Render.rows(output.err, [
            { label: "Server", value: label },
            ...(Option.isSome(previous)
              ? [{ label: "Replaced", value: previous.value }]
              : []),
          ]),
        ]);
        yield* output.identifier(id);
      }),
    });
  })
).pipe(
  Command.withDescription(
    "Make a deployment its server's active production deployment"
  ),
  Command.withExamples([
    {
      command:
        "manufact deployments promote 3f4693ad-22eb-40f3-87f5-77db64e9dd47",
    },
  ]),
  Command.annotate(HelpNotes, [
    "Moves the server's production traffic to this deployment and tears down the one it replaces.",
  ])
);

// ---------------------------------------------------------------------------
// delete
// ---------------------------------------------------------------------------

const remove = Command.make(
  "delete",
  { deployment: deploymentArgument, yes: yesFlag },
  Effect.fn("deployments.delete")(function* ({ deployment: id, yes }) {
    const output = yield* Output;
    const session = yield* Session;
    const client = yield* session.client;

    const deployment = yield* getDeployment(client, id);
    const server = yield* findServer(client, deployment.serverId);
    const label = serverLabel(server, deployment.serverId);
    const active = isActive(server, id);
    const effects = [
      "Deletes the deployment and tears down its infrastructure.",
      ...(active
        ? [
            `It's the active deployment of ${label}, which stops serving until another is promoted.`,
          ]
        : []),
      "This cannot be undone.",
    ];
    const target: Array<Row> = [
      { label: "Deployment", value: id },
      { label: "Server", value: label },
      {
        label: "Environment",
        value: `${environmentLabel(deployment)}${active ? " (active)" : ""}`,
      },
    ];

    if (!yes) {
      if (!output.mode.interactive) {
        return yield* new Failure({
          reason: "confirmation_required",
          message: `Can't delete deployment ${id} without confirmation in non-interactive mode.`,
          rows: target,
          next: [
            {
              instruction: "Delete it",
              argv: ["manufact", "deployments", "delete", id, "--yes"],
              when: "Only after a human approves: this cannot be undone",
            },
          ],
          data: {
            deployment: { id, serverId: deployment.serverId, active },
            effects,
          },
          userActionRequired: true,
        });
      }
      yield* output.stderr([
        ...Render.rows(output.err, target),
        "",
        ...effects.map((line) => Render.text(output.err, line)),
      ]);
      const confirmed = yield* promptOrCancel(
        Prompt.Confirm({ message: `Delete deployment ${id}?`, initial: false })
      );
      if (!confirmed)
        return yield* new Failure({
          reason: "canceled",
          message: "Canceled. Nothing was deleted.",
        });
    }

    yield* client.api.deleteDeployment(id, undefined).pipe(
      client.attempt({
        action: `delete deployment ${id}`,
        notFound: notFoundMessage(id),
        outcome: `deployment ${id} was deleted`,
        inspect: inspectStep(id),
        rows: target,
      })
    );

    yield* writeResult({
      json: () => ({
        deployment: { id },
        outcome: "deleted",
        next: jsonNext([
          {
            instruction: "See the remaining deployments",
            argv: [
              "manufact",
              "deployments",
              "list",
              "--server",
              deployment.serverId,
            ],
          },
        ]),
      }),
      human: Effect.gen(function* () {
        yield* output.stderr([
          ...(yes ? [] : [""]),
          Render.receipt(output.err, "Deleted", id),
          ...Render.rows(output.err, [{ label: "Server", value: label }]),
        ]);
        yield* output.identifier(id);
      }),
    });
  })
).pipe(
  Command.withDescription(
    "Delete a deployment and tear down its infrastructure"
  ),
  Command.withExamples([
    {
      command:
        "manufact deployments delete 3f4693ad-22eb-40f3-87f5-77db64e9dd47",
    },
    {
      command:
        "manufact deployments delete 3f4693ad-22eb-40f3-87f5-77db64e9dd47 --yes",
      description: "Delete without asking, in a script",
    },
  ]),
  Command.annotate(HelpNotes, [
    "Asks for confirmation. In non-interactive mode it fails with confirmation_required unless --yes is passed.",
  ])
);

export const deployments = Command.make("deployments").pipe(
  Command.withDescription("List, inspect, promote, and delete deployments"),
  Command.withSubcommands([list, inspect, promote, remove])
);
