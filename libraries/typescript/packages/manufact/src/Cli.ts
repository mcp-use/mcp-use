/**
 * The command tree and the top-level error boundary.
 *
 * Every failure is rendered exactly once, here or by the help presenter, and
 * leaves through `Runtime.errorExitCode`: 0 success, 1 failure, 2 usage or
 * missing input, 130 canceled.
 */
import { Effect, Layer } from "effect";
import { CliError, Command } from "effect/cli";
import * as Runtime from "effect/Runtime";
import { CloudApi, VERSION } from "./api/CloudApi.ts";
import { login, logout, whoami } from "./commands/auth.ts";
import { deployments } from "./commands/deployments.ts";
import { orgs } from "./commands/orgs.ts";
import { Failure, Reported } from "./domain/Failure.ts";
import * as GlobalOptions from "./GlobalOptions.ts";
import { CredentialStore } from "./services/CredentialStore.ts";
import { Output } from "./services/Output.ts";
import { Session } from "./services/Session.ts";
import { usageFailure } from "./ui/Help.ts";
import { sanitize } from "./ui/Text.ts";

/**
 * Services the command handlers share. Built inside the handler, after the
 * global options are parsed, so `--token`, `--org`, and `--global-config`
 * reach them; help and usage errors never build them.
 */
const AppLayer = Session.layer.pipe(
  Layer.provideMerge(CloudApi.layer),
  Layer.provideMerge(CredentialStore.layer)
);

const root = Command.make("manufact").pipe(
  Command.withDescription("Deploy and manage MCP servers on Manufact Cloud"),
  Command.withSubcommands([
    { group: "Account", commands: [login, logout, whoami, orgs] },
    { group: "Deployments", commands: [deployments] },
  ]),
  Command.provide(AppLayer),
  Command.withGlobalFlags(GlobalOptions.all)
);

const report = (failure: Failure) =>
  Effect.gen(function* () {
    const output = yield* Output;
    yield* output.failure(failure);
    return yield* new Reported({ code: failure[Runtime.errorExitCode] });
  });

/** Run the CLI on `argv` (without the executable and script). */
export const run = (argv: ReadonlyArray<string>) =>
  Command.runWith(root, { version: VERSION })(argv).pipe(
    Effect.catch((error) => {
      if (!CliError.isCliError(error)) return report(error);
      // A usage error's help was already presented; a bare group showed help.
      if (error._tag === "ShowHelp") {
        return error.errors.length === 0
          ? Effect.void
          : Effect.fail(new Reported({ code: 2 }));
      }
      return report(usageFailure(error, ["manufact"]));
    }),
    Effect.catchDefect((defect) =>
      report(
        new Failure({
          reason: "internal_error",
          message: "manufact hit an unexpected error. This is a bug.",
          details: [
            sanitize(
              defect instanceof Error
                ? `${defect.name}: ${defect.message}`
                : String(defect)
            ),
          ],
          hint: "Report it at https://github.com/mcp-use/mcp-use/issues with the command you ran.",
        })
      )
    )
  );
