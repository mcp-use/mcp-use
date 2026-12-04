/**
 * Every way a command can fail, as one error type.
 *
 * A failure carries a stable `reason` from the registry below, the human
 * headline, and the parts the error layout needs: detail lines, context and
 * ID rows, and recovery commands. The reason decides the error class, which
 * fixes the exit code and the JSON `status`, so commands never pick either.
 */
import { Schema } from "effect";
import * as Runtime from "effect/Runtime";

type ErrorClass =
  | "usage"
  | "missing_input"
  | "authentication"
  | "permission"
  | "not_found"
  | "conflict"
  | "rate_limit"
  | "network"
  | "platform"
  | "unknown_outcome"
  | "config"
  | "bug"
  | "canceled";

/** The reason registry. Codes are part of the JSON contract: never rename one. */
const registry = {
  invalid_arguments: "usage",
  unknown_option: "usage",
  unknown_command: "usage",
  agent_cannot_switch: "usage",
  missing_org: "missing_input",
  missing_argument: "missing_input",
  confirmation_required: "missing_input",
  login_required: "authentication",
  login_denied: "authentication",
  login_expired: "authentication",
  permission_denied: "permission",
  not_found: "not_found",
  conflict: "conflict",
  rate_limited: "rate_limit",
  network_error: "network",
  api_error: "platform",
  build_failed: "platform",
  unknown_outcome: "unknown_outcome",
  timeout: "unknown_outcome",
  invalid_config: "config",
  internal_error: "bug",
  canceled: "canceled",
} as const satisfies Record<string, ErrorClass>;

type Reason = keyof typeof registry;

const reasonCodes = Object.keys(registry) as [Reason, ...Array<Reason>];

/** A command the user can run, as argv. Rendered and quoted in one place. */
export const NextStep = Schema.Struct({
  instruction: Schema.String,
  argv: Schema.Array(Schema.String),
  when: Schema.optionalKey(Schema.String),
});
export type NextStep = typeof NextStep.Type;

export const Row = Schema.Struct({
  label: Schema.String,
  value: Schema.String,
});
export type Row = typeof Row.Type;

export class Failure extends Schema.TaggedError<Failure>()("Failure", {
  reason: Schema.Literals(reasonCodes),
  /** The headline: what failed, then the known cause. Written by the CLI. */
  message: Schema.String,
  /** Lines the headline can't hold, such as Cloud's attributed message. */
  details: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Context rows first, then ID rows. */
  rows: Schema.optionalKey(Schema.Array(Row)),
  /** Recovery: at most 2 commands, likeliest first. */
  next: Schema.optionalKey(Schema.Array(NextStep)),
  /** Recovery when no command applies. */
  hint: Schema.optionalKey(Schema.String),
  data: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  userActionRequired: Schema.optionalKey(Schema.Boolean),
  retryable: Schema.optionalKey(Schema.Boolean),
  retryAfter: Schema.optionalKey(Schema.Number),
  requestId: Schema.optionalKey(Schema.String),
}) {
  get errorClass(): ErrorClass {
    return registry[this.reason];
  }

  /** `action_required` when input or a human step would let the command run. */
  get status(): "action_required" | "error" {
    return this.errorClass === "missing_input" ||
      this.reason === "login_required"
      ? "action_required"
      : "error";
  }

  override get [Runtime.errorExitCode](): number {
    return exitCodeOf(this.reason);
  }
}

const exitCodeOf = (reason: Reason): number => {
  const errorClass = registry[reason];
  if (errorClass === "usage" || errorClass === "missing_input") return 2;
  if (errorClass === "canceled") return 130;
  return 1;
};

/**
 * A failure that was already written to stderr: only its exit code is left.
 * Help shown for a usage error ends this way, with exit code 2.
 */
export class Reported extends Schema.TaggedError<Reported>()("Reported", {
  code: Schema.Int,
}) {
  override get [Runtime.errorExitCode](): number {
    return this.code;
  }
}
