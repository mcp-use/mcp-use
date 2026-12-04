/**
 * Who the command acts as, and in which organization.
 *
 * Credentials resolve `--token`, then `MANUFACT_TOKEN`, then the stored
 * login, and only when a command needs them. The organization resolves
 * `--org`, then `MANUFACT_ORG`, then the current organization from the
 * stored login, then the only organization, then a prompt. A detected agent
 * never gets the current organization or a prompt: it passes `--org`.
 */
import { Config, Context, Effect, Layer, Option, Redacted } from "effect";
import { Prompt } from "effect/cli";
import {
  CloudApi,
  type CloudClient,
  type CredentialSource,
} from "../api/CloudApi.ts";
import type { ListOrganizations200 } from "../api/ManufactApi.gen.ts";
import { Failure } from "../domain/Failure.ts";
import * as GlobalOptions from "../GlobalOptions.ts";
import { sanitize } from "../ui/Text.ts";
import { CredentialStore, type StoredAuth } from "./CredentialStore.ts";
import { Mode } from "./Mode.ts";
import { promptOrCancel } from "./Prompts.ts";

export type Organization = ListOrganizations200["organizations"][number];

interface Credential {
  readonly key: Redacted.Redacted<string>;
  readonly source: CredentialSource;
  /** The stored login, when the key is the stored one. */
  readonly stored: StoredAuth | undefined;
}

type OrganizationSource = "flag" | "env" | "current" | "only" | "chosen";

interface ResolvedOrganization {
  readonly organization: Organization;
  readonly source: OrganizationSource;
}

/** The command a missing-organization error tells the user to run again. */
interface OrganizationUse {
  /** Completes "Can't … without an organization": `list deployments`. */
  readonly action: string;
  readonly argv: ReadonlyArray<string>;
}

export const organizationLabel = (organization: Organization) =>
  sanitize(organization.slug);

export const findOrganization = (
  organizations: ReadonlyArray<Organization>,
  selector: string
) =>
  organizations.find((item) => item.slug === selector || item.id === selector);

export class Session extends Context.Service<
  Session,
  {
    readonly credential: Effect.Effect<Credential, Failure>;
    readonly client: Effect.Effect<CloudClient, Failure>;
    readonly organizations: Effect.Effect<ReadonlyArray<Organization>, Failure>;
    readonly organization: (
      use: OrganizationUse
    ) => Effect.Effect<ResolvedOrganization, Failure>;
    /**
     * The organization a command would use without asking: `--org`,
     * `MANUFACT_ORG`, the current one, or the only one. Never prompts, and
     * none when the current one is gone or there are several to choose from.
     */
    readonly currentOrganization: Effect.Effect<
      Option.Option<ResolvedOrganization>,
      Failure
    >;
  }
>()("manufact/Session") {
  static readonly layer = Layer.effect(
    Session,
    Effect.gen(function* () {
      const store = yield* CredentialStore;
      const cloud = yield* CloudApi;
      const mode = yield* Mode;
      const services = yield* Effect.context<Prompt.Environment>();
      const tokenOption = yield* GlobalOptions.Token;
      const orgOption = yield* GlobalOptions.Org;
      const env = yield* Effect.orDie(
        Config.all({
          token: Config.option(Config.Redacted("MANUFACT_TOKEN")),
          org: Config.option(Config.String("MANUFACT_ORG")),
        })
      );

      const credential = yield* Effect.cached(
        Effect.gen(function* () {
          const stored = yield* store.read;
          if (Option.isSome(tokenOption)) {
            return {
              key: tokenOption.value,
              source: "flag",
              stored: undefined,
            } satisfies Credential;
          }
          const envToken = Option.filter(
            env.token,
            (value) => Redacted.value(value) !== ""
          );
          if (Option.isSome(envToken)) {
            const sameAsStored =
              stored.apiKey === Redacted.value(envToken.value);
            return {
              key: envToken.value,
              source: "env",
              stored: sameAsStored ? stored : undefined,
            } satisfies Credential;
          }
          if (stored.apiKey !== undefined && stored.apiKey !== "") {
            return {
              key: Redacted.make(stored.apiKey),
              source: "stored",
              stored,
            } satisfies Credential;
          }
          return yield* new Failure({
            reason: "login_required",
            message: "You're not logged in.",
            userActionRequired: true,
            ...(mode.interactive
              ? {
                  next: [
                    { instruction: "Log in", argv: ["manufact", "login"] },
                  ],
                }
              : {
                  hint: "Set MANUFACT_TOKEN to an API key from the Manufact dashboard, or run `manufact login` in a terminal.",
                }),
          });
        })
      );

      const client = yield* Effect.cached(
        credential.pipe(
          Effect.flatMap((current) =>
            cloud.connect({
              _tag: "ApiKey",
              key: current.key,
              source: current.source,
            })
          )
        )
      );

      const organizations = yield* Effect.cached(
        Effect.gen(function* () {
          const { api, attempt } = yield* client;
          const result = yield* api
            .listOrganizations(undefined)
            .pipe(attempt({ action: "list your organizations" }));
          return result.organizations;
        })
      );

      const explicit: Option.Option<{
        readonly selector: string;
        readonly source: "flag" | "env";
      }> = Option.match(orgOption, {
        onSome: (value) =>
          Option.some({ selector: value, source: "flag" as const }),
        onNone: () =>
          Option.map(
            Option.filter(env.org, (value) => value !== ""),
            (value) => ({ selector: value, source: "env" as const })
          ),
      });

      const listCommand = {
        instruction: "See your organizations",
        argv: ["manufact", "orgs", "list"],
      };

      // A bad MANUFACT_ORG fails before any request; `--org` is checked by the parser.
      const checkExplicit = Effect.suspend(() =>
        Option.isSome(explicit) &&
        !GlobalOptions.isOrgSelector(explicit.value.selector)
          ? Effect.fail(
              new Failure({
                reason: "invalid_arguments",
                message: "MANUFACT_ORG isn't an organization slug or ID.",
                hint: "Organization slugs use lowercase letters, numbers, and hyphens.",
              })
            )
          : Effect.void
      );

      const explicitOrganization = Effect.fnUntraced(function* (
        all: ReadonlyArray<Organization>
      ) {
        if (Option.isNone(explicit)) return Option.none<ResolvedOrganization>();
        const { selector, source } = explicit.value;
        const found = findOrganization(all, selector);
        if (found === undefined) {
          return yield* new Failure({
            reason: "not_found",
            message: `Couldn't find organization ${selector}.`,
            ...(source === "env"
              ? { rows: [{ label: "Source", value: "MANUFACT_ORG" }] }
              : {}),
            next: [listCommand],
          });
        }
        return Option.some<ResolvedOrganization>({
          organization: found,
          source,
        });
      });

      /** The stored current organization's ID. Agents never get one. */
      const storedOrganizationId = (current: Credential) =>
        mode.agent ? undefined : current.stored?.orgId;

      const currentOrganization = Effect.gen(function* () {
        yield* checkExplicit;
        const current = yield* credential;
        const all = yield* organizations;
        const fromExplicit = yield* explicitOrganization(all);
        if (Option.isSome(fromExplicit)) return fromExplicit;
        const storedId = storedOrganizationId(current);
        if (storedId !== undefined) {
          return Option.map(
            Option.fromNullishOr(findOrganization(all, storedId)),
            (organization): ResolvedOrganization => ({
              organization,
              source: "current",
            })
          );
        }
        const only = all.length === 1 ? all[0] : undefined;
        return Option.map(
          Option.fromNullishOr(only),
          (organization): ResolvedOrganization => ({
            organization,
            source: "only",
          })
        );
      });

      const organization = Effect.fn("Session.organization")(function* (
        use: OrganizationUse
      ) {
        yield* checkExplicit;
        const current = yield* credential;
        const all = yield* organizations;
        const fromExplicit = yield* explicitOrganization(all);
        if (Option.isSome(fromExplicit)) return fromExplicit.value;

        const storedId = storedOrganizationId(current);
        if (storedId !== undefined) {
          const found = findOrganization(all, storedId);
          if (found !== undefined)
            return {
              organization: found,
              source: "current",
            } satisfies ResolvedOrganization;
          return yield* new Failure({
            reason: "permission_denied",
            message: `Can't use organization ${current.stored?.orgSlug ?? storedId}. Your account isn't a member anymore.`,
            next: [
              {
                instruction: "Choose another organization",
                argv: ["manufact", "orgs", "switch"],
              },
            ],
          });
        }

        const only = all.length === 1 ? all[0] : undefined;
        if (only !== undefined)
          return {
            organization: only,
            source: "only",
          } satisfies ResolvedOrganization;
        if (all.length === 0) {
          return yield* new Failure({
            reason: "missing_org",
            message: `Can't ${use.action}. Your account isn't in an organization yet.`,
            hint: "Create one in the Manufact dashboard at https://manufact.com.",
            userActionRequired: true,
          });
        }
        if (mode.interactive) {
          const chosen = yield* promptOrCancel(
            Prompt.Select({
              message: "Which organization?",
              choices: all.map((item) => ({
                title: organizationLabel(item),
                description: sanitize(item.name),
                value: item,
              })),
            })
          ).pipe(Effect.provide(services));
          return {
            organization: chosen,
            source: "chosen",
          } satisfies ResolvedOrganization;
        }
        return yield* new Failure({
          reason: "missing_org",
          message: `Can't ${use.action} without an organization in non-interactive mode. ${all.length} organizations are available.`,
          next: [
            {
              instruction: "Pass the organization with --org",
              argv: [...use.argv, "--org", "<ORG>"],
              when: "Replace <ORG> with a slug from data.organizations",
            },
          ],
          data: {
            organizations: all.map((item) => ({
              slug: item.slug,
              name: item.name,
              id: item.id,
            })),
          },
        });
      });

      return Session.of({
        credential,
        client,
        organizations,
        organization,
        currentOrganization,
      });
    })
  );
}
