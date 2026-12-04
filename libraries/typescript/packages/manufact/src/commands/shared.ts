/**
 * Pieces several commands share: input grammars, deployment display, and
 * server lookups.
 */
import { DateTime, Duration, Effect, Option } from "effect";
import { Argument, Flag } from "effect/cli";
import type { CloudClient } from "../api/CloudApi.ts";
import type { GetDeployment200 } from "../api/ManufactApi.gen.ts";
import type { NextStep } from "../domain/Failure.ts";
import type { Theme } from "../ui/Render.ts";
import { compactDuration, parseTime, sanitize } from "../ui/Text.ts";

export type Deployment = GetDeployment200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SERVER =
  /^(?:[a-z0-9][a-z0-9-]{0,127}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export const deploymentArgument = Argument.String("deployment").pipe(
  Argument.withDescription("Deployment ID"),
  Argument.filterMap(
    (value) =>
      UUID.test(value) ? Option.some(value.toLowerCase()) : Option.none(),
    () => "Deployment IDs are UUIDs, like 3f4693ad-22eb-40f3-87f5-77db64e9dd47."
  )
);

export const serverFlag = Flag.String("server").pipe(
  Flag.withMetavar("SERVER"),
  Flag.withDescription("Only this server, by slug or ID"),
  Flag.filterMap(
    (value) => (SERVER.test(value) ? Option.some(value) : Option.none()),
    () => "Server slugs use lowercase letters, numbers, and hyphens."
  ),
  Flag.optional
);

export const yesFlag = Flag.Boolean("yes").pipe(
  Flag.withAlias("y"),
  Flag.withDescription(
    "Skip the confirmation; required in non-interactive mode"
  ),
  Flag.withDefault(false)
);

const DURATION = /^(\d+)(ms|s|m|h)$/;

/** `--timeout <DURATION>`: `90s`, `10m`, `1h`. */
export const timeoutFlag = (description: string) =>
  Flag.String("timeout").pipe(
    Flag.withMetavar("DURATION"),
    Flag.withDescription(description),
    Flag.filterMap(
      (value) => {
        const match = DURATION.exec(value);
        if (match === null) return Option.none();
        const amount = Number(match[1]);
        const unit = match[2];
        const duration =
          unit === "ms"
            ? Duration.millis(amount)
            : unit === "s"
              ? Duration.seconds(amount)
              : unit === "m"
                ? Duration.minutes(amount)
                : Duration.hours(amount);
        return amount > 0 ? Option.some(duration) : Option.none();
      },
      () => "Durations look like 90s, 10m, or 1h."
    ),
    Flag.optional
  );

export const inspectStep = (id: string): NextStep => ({
  instruction: "Check its status",
  argv: ["manufact", "deployments", "inspect", id],
});

/** Statuses that won't change without a new deployment or a promote. */
export const isTerminalStatus = (status: string) =>
  status === "running" || status === "stopped" || status === "failed";

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  building: "Building",
  deploying: "Deploying",
  running: "Running",
  stopped: "Stopped",
  failed: "Failed",
};

/** Known statuses in Title Case; unknown ones raw, never a crash. */
const statusLabel = (status: string) =>
  STATUS_LABELS[status] ?? sanitize(status);

export const styledStatus = (theme: Theme, status: string) => {
  const label = statusLabel(status);
  if (status === "running") return theme.green(label);
  if (status === "failed") return theme.red(label);
  if (status === "stopped") return label;
  return theme.yellow(label);
};

export const environmentLabel = (
  deployment: Pick<Deployment, "isProductionDeployment">
) => (deployment.isProductionDeployment === true ? "Production" : "Preview");

/** Build time, when the build started and finished. */
export const buildDuration = (
  deployment: Pick<Deployment, "buildStartedAt" | "buildCompletedAt">
) =>
  Option.zipWith(
    parseTime(deployment.buildStartedAt),
    parseTime(deployment.buildCompletedAt),
    (started, completed) =>
      compactDuration(
        DateTime.toEpochMillis(completed) - DateTime.toEpochMillis(started)
      )
  );

/** Server slugs for the given IDs, looked up 4 at a time. Unknown ones stay out. */
export const serverSlugs = Effect.fn("serverSlugs")(function* (
  client: CloudClient,
  serverIds: ReadonlyArray<string>
) {
  const unique = [...new Set(serverIds)];
  const entries = yield* Effect.forEach(
    unique,
    (id) =>
      client.api.getServer(id, undefined).pipe(
        Effect.map((server) => Option.some([id, server.slug ?? id] as const)),
        Effect.orElseSucceed(() => Option.none())
      ),
    { concurrency: 4 }
  );
  return new Map(entries.flatMap(Option.toArray));
});
