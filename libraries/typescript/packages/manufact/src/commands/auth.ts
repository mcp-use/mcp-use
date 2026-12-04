/**
 * `login`, `logout`, and `whoami`.
 *
 * `login` runs the OAuth device flow (RFC 8628): Cloud issues a code, the
 * user approves it in a browser, and the CLI trades the approval for a
 * short-lived session token, which it uses once to create the CLI's own API
 * key. Only that key is stored. `logout` revokes the key and deletes the file.
 */
import { hostname } from "node:os";
import {
  Config,
  DateTime,
  Duration,
  Effect,
  Option,
  Redacted,
  Ref,
  Schedule,
} from "effect";
import { Command, Flag, Prompt } from "effect/cli";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { CloudApi, type CloudClient, unauthorized } from "../api/CloudApi.ts";
import { Failure, type NextStep } from "../domain/Failure.ts";
import * as GlobalOptions from "../GlobalOptions.ts";
import {
  CredentialStore,
  type PendingLogin,
  type StoredAuth,
} from "../services/CredentialStore.ts";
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
import { compactDuration, isoTime, sanitize } from "../ui/Text.ts";
import { timeoutFlag } from "./shared.ts";

const CLIENT_ID = "manufact-cli";
const DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
/** Cloud caps API key names at 128 characters. */
const KEY_NAME = `manufact CLI · ${hostname()}`.slice(0, 128);

const switchStep: NextStep = {
  instruction: "Choose an organization",
  argv: ["manufact", "orgs", "switch"],
};

const environment = Config.all({
  token: Config.option(Config.String("MANUFACT_TOKEN")),
  org: Config.option(Config.String("MANUFACT_ORG")),
  ssh: Config.option(Config.String("SSH_CONNECTION")),
  sshTty: Config.option(Config.String("SSH_TTY")),
  display: Config.option(Config.String("DISPLAY")),
  wayland: Config.option(Config.String("WAYLAND_DISPLAY")),
  // Test-only: poll this often instead of the interval Cloud asks for.
  pollIntervalMs: Config.option(Config.Int("__MANUFACT_POLL_INTERVAL_MS")),
});

const nonEmpty = (value: Option.Option<string>) =>
  Option.filter(value, (item) => item !== "");

/** Warn when MANUFACT_TOKEN will keep overriding the stored login. */
const warnEnvToken = (token: Option.Option<string>, message: string) =>
  Effect.gen(function* () {
    if (Option.isNone(nonEmpty(token))) return;
    const output = yield* Output;
    yield* output.warn({ reason: "env_token_set", message });
  });

const organizationDocument = (organization: Organization | undefined) =>
  organization === undefined
    ? null
    : { id: organization.id, slug: organization.slug, name: organization.name };

/** Open a URL in the default browser. Succeeds with whether it worked. */
const openBrowser = Effect.fnUntraced(
  function* (url: string) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const [command, args] =
      process.platform === "darwin"
        ? ["open", [url]]
        : process.platform === "win32"
          ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
          : ["xdg-open", [url]];
    const code = yield* spawner.exitCode(
      ChildProcess.make(command, args, {
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
      })
    );
    return Number(code) === 0;
  },
  Effect.timeoutOrElse({
    duration: Duration.seconds(5),
    orElse: () => Effect.succeed(false),
  }),
  Effect.orElseSucceed(() => false)
);

type Poll =
  | { readonly _tag: "Pending" }
  | { readonly _tag: "Approved"; readonly token: string };
const pending: Poll = { _tag: "Pending" };

/**
 * Poll until the code is approved, denied, or expires. A resumed login may
 * already be approved, so it checks once before the first wait.
 */
const waitForApproval = Effect.fnUntraced(function* (
  client: CloudClient,
  device: PendingLogin,
  override: Option.Option<number>,
  resumed: boolean
) {
  const interval = yield* Ref.make(
    Option.match(override, {
      onNone: () => Duration.seconds(Math.max(1, device.intervalSeconds)),
      onSome: Duration.millis,
    })
  );
  const startOver = {
    instruction: "Start a new login",
    argv: ["manufact", "login"],
  };
  const check = client.api
    .pollDeviceToken({
      payload: {
        grant_type: DEVICE_GRANT,
        device_code: device.deviceCode,
        client_id: CLIENT_ID,
      },
    })
    .pipe(
      Effect.map(
        (response): Poll => ({
          _tag: "Approved",
          token: response.access_token,
        })
      ),
      Effect.catchTag("PollDeviceToken400", (error) => {
        switch (error.cause.error) {
          case "authorization_pending":
            return Effect.succeed(pending);
          case "slow_down":
            return Option.isSome(override)
              ? Effect.succeed(pending)
              : Effect.as(
                  Ref.update(interval, Duration.sum(Duration.seconds(5))),
                  pending
                );
          case "access_denied":
            return Effect.fail(
              new Failure({
                reason: "login_denied",
                message: "The login was denied in the browser.",
                next: [startOver],
              })
            );
          case "expired_token":
            return Effect.fail(
              new Failure({
                reason: "login_expired",
                message: "The login code expired before it was approved.",
                next: [startOver],
              })
            );
          default:
            // Don't echo Cloud's description: it may reflect the device code.
            return Effect.fail(
              new Failure({
                reason: "login_expired",
                message: "Manufact Cloud no longer accepts this login code.",
                next: [startOver],
              })
            );
        }
      }),
      client.attempt({ action: "check the login" }),
      // A dropped connection while waiting shouldn't end the login.
      Effect.retry({
        schedule: Schedule.exponential(Duration.seconds(1)),
        times: 3,
        while: (failure) => failure.reason === "network_error",
      })
    );
  const poll = Ref.get(interval).pipe(
    Effect.flatMap(Effect.sleep),
    Effect.andThen(check)
  );
  return yield* (resumed ? check : poll).pipe(
    Effect.flatMap((first) =>
      first._tag === "Approved"
        ? Effect.succeed(first)
        : poll.pipe(
            Effect.repeat({
              until: (result): result is Extract<Poll, { _tag: "Approved" }> =>
                result._tag === "Approved",
            })
          )
    )
  );
});

/** Pick the current organization after a login, without failing the login. */
const chooseOrganization = Effect.fnUntraced(function* (
  client: CloudClient,
  organizations: ReadonlyArray<Organization>,
  selector: Option.Option<string>,
  previous: StoredAuth
) {
  const output = yield* Output;
  if (Option.isSome(selector)) {
    const found = findOrganization(organizations, selector.value);
    if (found !== undefined) return found;
    yield* output.warn({
      reason: "org_not_found",
      message: `Couldn't find organization ${sanitize(selector.value)}, so none was chosen.`,
    });
  }
  if (previous.orgId !== undefined) {
    const found = findOrganization(organizations, previous.orgId);
    if (found !== undefined) return found;
  }
  if (organizations.length === 1) return organizations[0];
  if (organizations.length === 0) return undefined;
  if (output.mode.interactive) {
    return yield* promptOrCancel(
      Prompt.Select({
        message: "Which organization should commands use?",
        choices: organizations.map((item) => ({
          title: organizationLabel(item),
          description: sanitize(item.name),
          value: item,
        })),
      })
    );
  }
  const preferences = yield* client.api
    .getUserPreferences(undefined)
    .pipe(Effect.option);
  const preferred = Option.flatMapNullishOr(
    preferences,
    (value) => value.defaultOrganizationId
  );
  return Option.isSome(preferred)
    ? findOrganization(organizations, preferred.value)
    : undefined;
});

export const login = Command.make(
  "login",
  {
    noOpen: Flag.Boolean("no-open").pipe(
      Flag.withoutNegation,
      Flag.withDescription("Print the login URL without opening a browser"),
      Flag.withDefault(false)
    ),
    noWait: Flag.Boolean("no-wait").pipe(
      Flag.withoutNegation,
      Flag.withDescription(
        "Start the login and exit; run `manufact login` again to finish it"
      ),
      Flag.withDefault(false)
    ),
    timeout: timeoutFlag(
      "How long to wait for approval (default: until the code expires)"
    ),
  },
  Effect.fn("login")(function* ({ noOpen, noWait, timeout }) {
    const output = yield* Output;
    const store = yield* CredentialStore;
    const cloud = yield* CloudApi;
    const orgFlag = yield* GlobalOptions.Org;
    const env = yield* Effect.orDie(environment);
    const now = DateTime.toEpochMillis(yield* DateTime.now);

    const resumable = Option.filter(
      yield* store.readPending,
      (item) => item.expiresAt > now + 10_000
    );
    if (Option.isNone(resumable) && output.mode.json && !noWait) {
      return yield* new Failure({
        reason: "invalid_arguments",
        message:
          "Can't show the login code with --json while waiting for approval.",
        next: [
          {
            instruction:
              "Start the login, then run `manufact login --json` to finish it",
            argv: ["manufact", "login", "--no-wait", "--json"],
          },
        ],
      });
    }

    const previous = yield* store.read.pipe(
      Effect.orElseSucceed((): StoredAuth => ({}))
    );
    const anonymous = yield* cloud.connect({ _tag: "Anonymous" });
    const selector = Option.orElse(orgFlag, () => nonEmpty(env.org));

    const device = yield* Option.match(resumable, {
      onSome: Effect.succeed,
      onNone: () =>
        anonymous.api
          .requestDeviceCode({
            payload: { client_id: CLIENT_ID, scope: "openid profile email" },
          })
          .pipe(
            anonymous.attempt({ action: "start the login" }),
            Effect.map(
              (code): PendingLogin => ({
                deviceCode: code.device_code,
                userCode: code.user_code,
                verificationUri: code.verification_uri,
                ...(code.verification_uri_complete !== undefined
                  ? { verificationUriComplete: code.verification_uri_complete }
                  : {}),
                expiresAt: now + code.expires_in * 1000,
                intervalSeconds: code.interval,
                ...(Option.isSome(selector) ? { org: selector.value } : {}),
              })
            )
          ),
    });
    const url = device.verificationUriComplete ?? device.verificationUri;
    const codeRows = Render.rows(output.err, [
      { label: "URL", value: url },
      { label: "Code", value: device.userCode },
    ]);
    const finish: NextStep = {
      instruction: "Finish the login after approving it",
      argv: ["manufact", "login"],
    };

    if (noWait) {
      yield* store.writePending(device);
      return yield* writeResult({
        json: () => ({
          outcome: "started",
          verificationUri: url,
          userCode: device.userCode,
          expiresAt: isoTime(DateTime.makeUnsafe(device.expiresAt)),
          next: jsonNext([
            { ...finish, argv: ["manufact", "login", "--json"] },
          ]),
        }),
        human: Effect.gen(function* () {
          yield* output.stdout([url]);
          yield* output.info([
            Render.text(
              output.err,
              "Open this URL and confirm the code to log in:"
            ),
            ...codeRows,
            "",
            ...Render.nextSteps(output.err, [finish]),
          ]);
        }),
      });
    }

    const localDesktop =
      Option.isNone(env.ssh) &&
      Option.isNone(env.sshTty) &&
      (process.platform === "darwin" ||
        process.platform === "win32" ||
        Option.isSome(env.display) ||
        Option.isSome(env.wayland));
    const opened =
      output.mode.interactive && localDesktop && !noOpen
        ? yield* openBrowser(url)
        : false;
    yield* output.info([
      ...(Option.isSome(resumable)
        ? [Render.text(output.err, "Resuming the login started earlier.")]
        : []),
      Render.text(
        output.err,
        opened
          ? "Opened your browser. Confirm this code there:"
          : "Open this URL and confirm the code to log in:"
      ),
      ...codeRows,
      "",
      Render.text(output.err, output.err.faint("Waiting for approval…")),
    ]);

    const remaining = Duration.millis(Math.max(0, device.expiresAt - now));
    const limit = Option.match(timeout, {
      onNone: () => remaining,
      onSome: (value) => Duration.min(value, remaining),
    });
    const approved = yield* waitForApproval(
      anonymous,
      device,
      env.pollIntervalMs,
      Option.isSome(resumable)
    ).pipe(
      Effect.timeoutOrElse({
        duration: limit,
        orElse: () =>
          Duration.isLessThan(limit, remaining)
            ? store.writePending(device).pipe(
                Effect.andThen(
                  Effect.fail(
                    new Failure({
                      reason: "timeout",
                      message: `Stopped waiting after ${compactDuration(Duration.toMillis(limit))}. The login code is still valid.`,
                      next: [
                        {
                          instruction: "Keep waiting",
                          argv: ["manufact", "login"],
                        },
                      ],
                    })
                  )
                )
              )
            : Effect.fail(
                new Failure({
                  reason: "login_expired",
                  message: "The login code expired before it was approved.",
                  next: [
                    {
                      instruction: "Start a new login",
                      argv: ["manufact", "login"],
                    },
                  ],
                })
              ),
      }),
      // Keep a code that's still valid for the next `login`; drop a dead one.
      Effect.tapError((failure) =>
        failure.reason === "timeout" ? Effect.void : store.removePending
      )
    );

    // The session token is used once, to create the CLI's own API key.
    const session = yield* cloud.connect({
      _tag: "Bearer",
      token: Redacted.make(approved.token),
    });
    const created = yield* session.api
      .createApiKey({ payload: { name: KEY_NAME, prefix: "mcp_" } })
      .pipe(
        session.attempt({
          action: "create the CLI's API key",
          outcome: "the CLI's API key was created",
        })
      );
    const keyName = sanitize(created.name ?? KEY_NAME);
    // Store the key before anything else can fail, so `logout` can revoke it.
    const stored: StoredAuth = {
      apiKey: created.key,
      keyId: created.id,
      keyName,
    };
    yield* store.write(stored);
    yield* store.removePending;

    const client = yield* cloud.connect({
      _tag: "ApiKey",
      key: Redacted.make(created.key),
      source: "stored",
    });
    const [user, organizations] = yield* Effect.all(
      [
        client.api
          .getSession(undefined)
          .pipe(client.attempt({ action: "read your account" })),
        client.api
          .listOrganizations(undefined)
          .pipe(client.attempt({ action: "list your organizations" })),
      ],
      { concurrency: 2 }
    );
    if (user === null)
      return yield* unauthorized({
        _tag: "ApiKey",
        key: Redacted.make(created.key),
        source: "stored",
      });
    const organization = yield* chooseOrganization(
      client,
      organizations.organizations,
      Option.orElse(selector, () => Option.fromNullishOr(device.org)),
      previous
    );
    if (organization !== undefined) {
      yield* store.write({
        ...stored,
        orgId: organization.id,
        orgName: organization.name,
        orgSlug: organization.slug,
      });
    }

    // Revoke the key the previous `manufact login` created. Best effort: the
    // new login already works.
    if (
      previous.apiKey !== undefined &&
      previous.keyId !== undefined &&
      previous.keyId !== created.id
    ) {
      const old = yield* cloud.connect({
        _tag: "ApiKey",
        key: Redacted.make(previous.apiKey),
        source: "stored",
      });
      yield* old.api.deleteApiKey({ payload: { keyId: previous.keyId } }).pipe(
        old.attempt({
          action: "revoke the previous CLI key",
          outcome: "the previous CLI key was revoked",
        }),
        Effect.catchIf(
          (failure) =>
            failure.reason !== "login_required" &&
            failure.reason !== "not_found",
          () =>
            output.warn({
              reason: "previous_key_not_revoked",
              message: `Couldn't revoke the previous CLI key${previous.keyName !== undefined ? ` (${sanitize(previous.keyName)})` : ""}. Revoke it in the Manufact dashboard.`,
            })
        ),
        Effect.ignore
      );
    }

    if (organization === undefined && organizations.organizations.length > 1) {
      yield* output.warn({
        reason: "no_current_org",
        message:
          "No current organization. Commands will ask for one, or pass --org.",
      });
    }
    yield* warnEnvToken(
      env.token,
      "MANUFACT_TOKEN is set, so commands keep using it instead of this login."
    );

    const email = sanitize(user.user.email);
    yield* writeResult({
      json: () => ({
        outcome: "logged_in",
        user: {
          id: user.user.id,
          email: user.user.email,
          name: user.user.name,
        },
        organization: organizationDocument(organization),
        apiKey: { id: created.id, name: keyName },
        file: store.authPath,
      }),
      human: Effect.gen(function* () {
        yield* output.stderr([
          "",
          Render.receipt(output.err, "Logged in", email),
          ...Render.rows(output.err, [
            {
              label: "Organization",
              value:
                organization !== undefined
                  ? organizationLabel(organization)
                  : "None",
            },
            { label: "API key", value: keyName },
          ]),
          ...(organization === undefined &&
          organizations.organizations.length > 1
            ? ["", ...Render.nextSteps(output.err, [switchStep])]
            : []),
        ]);
        yield* output.identifier(email);
      }),
    });
  })
).pipe(
  Command.withDescription("Log in to Manufact Cloud in your browser"),
  Command.withExamples([
    { command: "manufact login", description: "Log in, opening your browser" },
    {
      command: "manufact login --no-open",
      description: "Log in from a machine without a browser",
    },
    {
      command: "manufact login --no-wait --json",
      description:
        "Start a login in a script or agent, then finish it with `manufact login --json`",
    },
  ]),
  Command.annotate(HelpNotes, [
    "Creates an API key named after this machine and stores it in ~/.manufact/auth.json.",
    "Logging in again replaces and revokes the key the previous login created.",
    "In CI, set MANUFACT_TOKEN to an API key instead of logging in.",
  ])
);

type RevokeStatus = "revoked" | "already_invalid" | "failed" | "kept";

export const logout = Command.make(
  "logout",
  {},
  Effect.fn("logout")(function* () {
    const output = yield* Output;
    const store = yield* CredentialStore;
    const cloud = yield* CloudApi;
    const env = yield* Effect.orDie(environment);

    // A broken file is still a login to remove.
    const stored = yield* store.read.pipe(
      Effect.orElseSucceed((): StoredAuth => ({}))
    );
    const apiKey = stored.apiKey;

    let status: RevokeStatus | undefined;
    if (apiKey !== undefined && stored.keyId !== undefined) {
      const client = yield* cloud.connect({
        _tag: "ApiKey",
        key: Redacted.make(apiKey),
        source: "stored",
      });
      status = yield* client.api
        .deleteApiKey({ payload: { keyId: stored.keyId } })
        .pipe(
          client.attempt({
            action: "revoke the CLI's API key",
            outcome: "the API key was revoked",
          }),
          Effect.map(
            (result): RevokeStatus => (result.success ? "revoked" : "failed")
          ),
          Effect.catchIf(
            (failure) =>
              failure.reason === "login_required" ||
              failure.reason === "not_found",
            () => Effect.succeed<RevokeStatus>("already_invalid")
          ),
          Effect.orElseSucceed((): RevokeStatus => "failed")
        );
    } else if (apiKey !== undefined) {
      status = "kept";
    }

    const removed = yield* store.remove;
    yield* store.removePending;
    const keyName = sanitize(stored.keyName ?? "API key");

    if (status === "failed") {
      yield* output.warn({
        reason: "key_not_revoked",
        message: `Couldn't revoke ${keyName} on Manufact Cloud. Revoke it in the Manufact dashboard.`,
      });
    } else if (status === "kept") {
      yield* output.warn({
        reason: "key_not_revoked",
        message:
          "Kept the stored API key on Manufact Cloud: `manufact login` didn't create it.",
      });
    }
    yield* warnEnvToken(
      env.token,
      "MANUFACT_TOKEN is still set, so commands keep using it."
    );

    const outcome = removed ? "logged_out" : "unchanged";
    yield* writeResult({
      json: () => ({
        outcome,
        apiKey:
          status === undefined
            ? null
            : { name: stored.keyName ?? null, status },
        file: { path: store.authPath, removed },
      }),
      human: removed
        ? output.stderr([
            Render.receipt(output.err, "Logged out", ""),
            ...Render.rows(output.err, [
              ...(status !== undefined
                ? [
                    {
                      label: "API key",
                      value: `${keyName} (${status === "revoked" || status === "already_invalid" ? "revoked" : "not revoked"})`,
                    },
                  ]
                : []),
              { label: "Removed", value: store.authDisplayPath },
            ]),
          ])
        : output.stderr([
            Render.text(output.err, "You're already logged out."),
          ]),
    });
  })
).pipe(
  Command.withDescription(
    "Log out: revoke the CLI's API key and delete the stored login"
  ),
  Command.withExamples([{ command: "manufact logout" }]),
  Command.annotate(HelpNotes, [
    "Deletes ~/.manufact/auth.json even when Manufact Cloud can't be reached.",
  ])
);

const credentialLabel = (source: "flag" | "env" | "stored", path: string) =>
  source === "flag" ? "--token" : source === "env" ? "MANUFACT_TOKEN" : path;

export const whoami = Command.make(
  "whoami",
  {},
  Effect.fn("whoami")(function* () {
    const output = yield* Output;
    const session = yield* Session;
    const store = yield* CredentialStore;
    const credential = yield* session.credential;
    const { api, attempt } = yield* session.client;
    const result = yield* api
      .getSession(undefined)
      .pipe(attempt({ action: "check your login" }));
    if (result === null) {
      return yield* unauthorized({
        _tag: "ApiKey",
        key: credential.key,
        source: credential.source,
      });
    }
    const current = yield* session.currentOrganization;
    const organization = Option.getOrUndefined(
      Option.map(current, (item) => item.organization)
    );
    const email = sanitize(result.user.email);

    yield* writeResult({
      json: () => ({
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
        },
        organization: organizationDocument(organization),
        credentials: {
          source: credential.source,
          ...(credential.source === "stored" ? { path: store.authPath } : {}),
        },
      }),
      human: Effect.gen(function* () {
        yield* output.stdout([email]);
        yield* output.stderr(
          Render.rows(output.err, [
            {
              label: "Organization",
              value:
                organization !== undefined
                  ? organizationLabel(organization)
                  : "None",
            },
            {
              label: "Credentials",
              value: credentialLabel(credential.source, store.authDisplayPath),
            },
          ])
        );
      }),
    });
  })
).pipe(
  Command.withDescription("Show the account the CLI is logged in as"),
  Command.withExamples([
    { command: "manufact whoami" },
    { command: "manufact whoami --json" },
  ])
);
