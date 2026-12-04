/**
 * `orgs list` and `orgs switch`: the organizations the login belongs to, and
 * which one commands use when `--org` and `MANUFACT_ORG` are unset.
 */
import { Effect, Option } from "effect";
import { Argument, Command, Prompt } from "effect/cli";
import { Failure } from "../domain/Failure.ts";
import * as GlobalOptions from "../GlobalOptions.ts";
import { CredentialStore } from "../services/CredentialStore.ts";
import { Output, writeResult } from "../services/Output.ts";
import { promptOrCancel } from "../services/Prompts.ts";
import {
  findOrganization,
  type Organization,
  organizationLabel,
  Session,
} from "../services/Session.ts";
import { HelpNotes } from "../ui/Help.ts";
import * as Render from "../ui/Render.ts";
import { sanitize } from "../ui/Text.ts";

const organizationDocument = (organization: Organization) => ({
  id: organization.id,
  slug: organization.slug,
  name: organization.name,
  role: organization.role,
});

const list = Command.make(
  "list",
  {},
  Effect.fn("orgs.list")(function* () {
    const output = yield* Output;
    const session = yield* Session;
    const organizations = yield* session.organizations;
    const current = Option.map(
      yield* session.currentOrganization,
      (item) => item.organization
    );
    const currentId = Option.getOrUndefined(
      Option.map(current, (item) => item.id)
    );

    yield* writeResult({
      json: () => ({
        organizations: organizations.map((item) => ({
          ...organizationDocument(item),
          current: item.id === currentId,
        })),
        pagination: { next: null },
      }),
      human: Effect.gen(function* () {
        const table = Render.table(
          output.out,
          [
            {
              header: "Slug",
              value: (item: Organization) => organizationLabel(item),
            },
            {
              header: "Name",
              value: (item: Organization) => sanitize(item.name),
              shrink: true,
            },
            {
              header: "Role",
              value: (item: Organization) => sanitize(item.role),
            },
            { header: "ID", value: (item: Organization) => item.id },
          ],
          organizations
        );
        if (organizations.length === 0) {
          if (!output.out.mode.tty) yield* output.stdout(table);
          return yield* output.stderr([
            Render.text(
              output.err,
              "No organizations. Create one in the Manufact dashboard at https://manufact.com."
            ),
          ]);
        }
        if (Option.isSome(current)) {
          yield* output.stderr([
            ...Render.rows(output.err, [
              { label: "Current", value: organizationLabel(current.value) },
            ]),
            "",
          ]);
        }
        yield* output.stdout(table);
      }),
    });
  })
).pipe(
  Command.withDescription("List your organizations"),
  Command.withExamples([
    { command: "manufact orgs list" },
    { command: "manufact orgs list --json" },
  ])
);

const switchOrganization = Command.make(
  "switch",
  {
    target: Argument.String("org").pipe(
      Argument.withDescription("Organization slug or ID; asks when left out"),
      Argument.filterMap(
        (value) =>
          GlobalOptions.isOrgSelector(value)
            ? Option.some(value)
            : Option.none(),
        () => "Organization slugs use lowercase letters, numbers, and hyphens."
      ),
      Argument.optional
    ),
  },
  Effect.fn("orgs.switch")(function* ({ target }) {
    const output = yield* Output;
    const session = yield* Session;
    const store = yield* CredentialStore;
    const orgFlag = yield* GlobalOptions.Org;

    if (output.mode.agent) {
      return yield* new Failure({
        reason: "agent_cannot_switch",
        message:
          "Agents can't switch the current organization. Pass --org to each command instead.",
        hint: "The current organization belongs to the person who logged in, so agents name one explicitly.",
      });
    }
    const credential = yield* session.credential;
    const stored = credential.stored;
    if (stored === undefined) {
      return yield* new Failure({
        reason: "conflict",
        message: `Can't switch organizations while using ${credential.source === "flag" ? "--token" : "MANUFACT_TOKEN"}.`,
        hint: "Pass --org or set MANUFACT_ORG instead; the current organization belongs to the stored login.",
      });
    }

    const organizations = yield* session.organizations;
    const selector = Option.orElse(target, () => orgFlag);
    const chosen: Organization = yield* Option.match(selector, {
      onSome: (value) => {
        const found = findOrganization(organizations, value);
        return found !== undefined
          ? Effect.succeed(found)
          : Effect.fail(
              new Failure({
                reason: "not_found",
                message: `Couldn't find organization ${value}.`,
                next: [
                  {
                    instruction: "See your organizations",
                    argv: ["manufact", "orgs", "list"],
                  },
                ],
              })
            );
      },
      onNone: () => {
        if (organizations.length === 0) {
          return Effect.fail(
            new Failure({
              reason: "missing_org",
              message:
                "Can't switch organizations. Your account isn't in an organization yet.",
              hint: "Create one in the Manufact dashboard at https://manufact.com.",
              userActionRequired: true,
            })
          );
        }
        if (output.mode.interactive) {
          return promptOrCancel(
            Prompt.Select({
              message: "Switch to which organization?",
              choices: organizations.map((item) => ({
                title: organizationLabel(item),
                description: `${sanitize(item.name)}${item.id === stored.orgId ? " (current)" : ""}`,
                value: item,
              })),
            })
          );
        }
        return Effect.fail(
          new Failure({
            reason: "missing_org",
            message: `Can't choose an organization in non-interactive mode. ${organizations.length} organizations are available.`,
            next: [
              {
                instruction: "Name the organization",
                argv: ["manufact", "orgs", "switch", "<ORG>"],
                when: "Replace <ORG> with a slug from data.organizations",
              },
            ],
            data: { organizations: organizations.map(organizationDocument) },
          })
        );
      },
    });

    const label = organizationLabel(chosen);
    if (stored.orgId === chosen.id) {
      return yield* writeResult({
        json: () => ({
          organization: organizationDocument(chosen),
          outcome: "unchanged",
        }),
        human: Effect.gen(function* () {
          yield* output.stderr([
            Render.text(
              output.err,
              `${label} is already the current organization.`
            ),
          ]);
          yield* output.identifier(label);
        }),
      });
    }

    yield* store.write({
      ...stored,
      orgId: chosen.id,
      orgName: chosen.name,
      orgSlug: chosen.slug,
    });
    yield* writeResult({
      json: () => ({
        organization: organizationDocument(chosen),
        outcome: "switched",
      }),
      human: Effect.gen(function* () {
        yield* output.stderr([
          Render.receipt(output.err, "Switched to", label),
          ...Render.rows(output.err, [
            { label: "Name", value: sanitize(chosen.name) },
          ]),
        ]);
        yield* output.identifier(label);
      }),
    });
  })
).pipe(
  Command.withDescription("Change the organization commands use by default"),
  Command.withExamples([
    { command: "manufact orgs switch", description: "Choose from a list" },
    {
      command: "manufact orgs switch acme",
      description: "Switch to the acme organization",
    },
  ]),
  Command.annotate(HelpNotes, [
    "Saves the choice in ~/.manufact/auth.json. --org and MANUFACT_ORG still win for a single command.",
    "Agents can't switch; they pass --org to each command.",
  ])
);

export const orgs = Command.make("orgs").pipe(
  Command.withDescription("List and switch organizations"),
  Command.withSubcommands([list, switchOrganization])
);
