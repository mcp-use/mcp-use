/**
 * The Manufact Cloud client: the generated `ManufactApi` behind one base URL,
 * one auth header, GET-only retries, and the one place that turns HTTP
 * failures into CLI failures.
 */
import {
  Config,
  Context,
  Duration,
  Effect,
  flow,
  Layer,
  Option,
  Predicate,
  Redacted,
  Schedule,
} from "effect";
import type { Schema } from "effect";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientError,
  HttpClientRequest,
} from "effect/http";
import packageJson from "../../package.json" with { type: "json" };
import { Failure, type NextStep, type Row } from "../domain/Failure.ts";
import * as GlobalOptions from "../GlobalOptions.ts";
import { Output } from "../services/Output.ts";
import { sanitize } from "../ui/Text.ts";
import * as ManufactApi from "./ManufactApi.gen.ts";

export const VERSION: string = packageJson.version;

const DEFAULT_ORIGIN = "https://cloud.manufact.com";

/** Where the API key came from, which decides what a 401 tells the user. */
export type CredentialSource = "flag" | "env" | "stored";

type Auth =
  | { readonly _tag: "Anonymous" }
  | {
      readonly _tag: "ApiKey";
      readonly key: Redacted.Redacted<string>;
      readonly source: CredentialSource;
    }
  | { readonly _tag: "Bearer"; readonly token: Redacted.Redacted<string> };

/** What a request was for, so its failure reads as CLI copy. */
export interface Attempt {
  /** Completes "Couldn't …": `list deployments in acme`. */
  readonly action: string;
  /** The headline for a 404: `Couldn't find deployment 3f46… in acme.` */
  readonly notFound?: string;
  /**
   * Set for mutations that aren't idempotent: what may have happened when the
   * response is lost, such as `deployment 3f46… was deleted`.
   */
  readonly outcome?: string;
  /** How to check the state after an unknown outcome. */
  readonly inspect?: NextStep;
  readonly rows?: ReadonlyArray<Row>;
}

type HandledError = HttpClientError.HttpClientError | Schema.SchemaError;

export interface CloudClient {
  readonly api: ManufactApi.ManufactApi;
  readonly host: string;
  /** Map transport, status, and decoding failures of `self` to a `Failure`. */
  readonly attempt: (
    attempt: Attempt
  ) => <A, E, R>(
    self: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, Failure | Exclude<E, HandledError>, R>;
}

const REQUEST_ID_HEADERS = [
  "x-railway-request-id",
  "x-request-id",
  "cf-ray",
] as const;

const isHandled = (error: unknown): error is HandledError =>
  HttpClientError.isHttpClientError(error) ||
  Predicate.isTagged(error, "SchemaError");

/** The message in an error body: `{ error }`, `{ message }`, or OAuth's `error_description`. */
const remoteMessage = (description: string | undefined): string | undefined => {
  if (description === undefined) return undefined;
  try {
    const body: unknown = JSON.parse(description);
    if (!Predicate.isObject(body)) return undefined;
    for (const key of ["message", "error_description", "error"] as const) {
      const value = (body as Record<string, unknown>)[key];
      if (Predicate.isString(value) && value !== "") return sanitize(value);
    }
  } catch {
    return undefined;
  }
  return undefined;
};

const retryAfterSeconds = (value: string | undefined): number | undefined => {
  if (value === undefined) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const at = Date.parse(value);
  return Number.isNaN(at)
    ? undefined
    : Math.max(0, Math.ceil((at - Date.now()) / 1000));
};

/** The failure for a rejected API key, worded for where the key came from. */
export const unauthorized = (auth: Auth): Failure => {
  const login: NextStep = {
    instruction: "Log in again",
    argv: ["manufact", "login"],
  };
  if (auth._tag === "ApiKey" && auth.source === "env") {
    return new Failure({
      reason: "login_required",
      message: "MANUFACT_TOKEN isn't a valid API key.",
      hint: "Set MANUFACT_TOKEN to an API key from the Manufact dashboard, or unset it to use your login.",
      userActionRequired: true,
    });
  }
  if (auth._tag === "ApiKey" && auth.source === "flag") {
    return new Failure({
      reason: "login_required",
      message: "The --token value isn't a valid API key.",
      hint: "Pass an API key from the Manufact dashboard, or leave out --token to use your login.",
      userActionRequired: true,
    });
  }
  return new Failure({
    reason: "login_required",
    message: "Your login expired.",
    next: [login],
    userActionRequired: true,
  });
};

const toFailure = (
  auth: Auth,
  host: string,
  attempt: Attempt,
  error: HandledError
): Failure => {
  const mutation = attempt.outcome !== undefined;
  const rows = attempt.rows ?? [];
  if (!HttpClientError.isHttpClientError(error)) {
    return new Failure({
      reason: "api_error",
      message: `Failed to ${attempt.action}. Manufact Cloud sent a response this version of manufact can't read.`,
      rows,
      hint: "Update manufact, or report this with --debug output if it persists.",
    });
  }
  const reason = error.reason;
  const response = error.response;
  const requestId = REQUEST_ID_HEADERS.map(
    (name) => response?.headers[name]
  ).find(Predicate.isString);
  const idRows =
    requestId !== undefined
      ? [...rows, { label: "Request ID", value: requestId }]
      : rows;
  const unknownOutcome = (cause: string) =>
    new Failure({
      reason: "unknown_outcome",
      message: `Can't confirm whether ${attempt.outcome}. ${cause}`,
      rows: idRows,
      ...(attempt.inspect ? { next: [attempt.inspect] } : {}),
      retryable: false,
      ...(requestId !== undefined ? { requestId } : {}),
    });

  if (reason._tag !== "StatusCodeError") {
    const timedOut =
      reason._tag === "TransportError" &&
      String(reason.cause).includes("Timeout");
    const cause = timedOut
      ? "The request timed out."
      : "The connection failed.";
    if (mutation && reason._tag === "TransportError")
      return unknownOutcome(cause);
    if (reason._tag === "TransportError") {
      return new Failure({
        reason: "network_error",
        message: `Couldn't reach ${host}. ${cause}`,
        rows,
        hint: "Check your connection and any HTTPS_PROXY setting, then run the command again.",
        retryable: !mutation,
      });
    }
    return new Failure({
      reason: "api_error",
      message: `Failed to ${attempt.action}. Manufact Cloud sent a response this version of manufact can't read.`,
      rows: idRows,
      ...(requestId !== undefined ? { requestId } : {}),
    });
  }

  const status = reason.response.status;
  const message = remoteMessage(reason.description);
  const details = message !== undefined ? [`Manufact Cloud: ${message}`] : [];
  const data =
    message !== undefined ? { remoteMessage: message, status } : { status };

  if (status === 401) return unauthorized(auth);
  if (status === 403) {
    return new Failure({
      reason: "permission_denied",
      message: `You don't have access to ${attempt.action}.`,
      details,
      rows,
      data,
      hint: "Ask an owner or admin of the organization for access.",
    });
  }
  if (status === 404 && attempt.notFound !== undefined) {
    return new Failure({
      reason: "not_found",
      message: attempt.notFound,
      rows,
      data,
    });
  }
  if (status === 429) {
    const retryAfter = retryAfterSeconds(
      reason.response.headers["retry-after"]
    );
    return new Failure({
      reason: "rate_limited",
      message:
        retryAfter !== undefined
          ? `Too many requests to Manufact Cloud. Try again in ${retryAfter}s.`
          : "Too many requests to Manufact Cloud. Try again in a minute.",
      rows,
      data,
      retryable: true,
      ...(retryAfter !== undefined ? { retryAfter } : {}),
    });
  }
  if (status >= 500 && mutation)
    return unknownOutcome("Manufact Cloud returned an error.");
  if (status === 400 || status === 409 || status === 422) {
    return new Failure({
      reason: mutation ? "conflict" : "api_error",
      message: `Couldn't ${attempt.action}.`,
      details,
      rows: idRows,
      data,
      ...(requestId !== undefined ? { requestId } : {}),
    });
  }
  return new Failure({
    reason: "api_error",
    message: `Failed to ${attempt.action}. Manufact Cloud returned an error.`,
    details: [...details, `HTTP ${status}`],
    rows: idRows,
    data,
    retryable: !mutation,
    ...(requestId !== undefined ? { requestId } : {}),
  });
};

export class CloudApi extends Context.Service<
  CloudApi,
  { readonly connect: (auth: Auth) => Effect.Effect<CloudClient, Failure> }
>()("manufact/CloudApi") {
  static readonly layer = Layer.effect(
    CloudApi,
    Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;
      const output = yield* Output;
      const debug = yield* GlobalOptions.Debug;
      const configured = yield* Effect.orDie(
        Config.option(Config.String("MANUFACT_API_URL"))
      );

      // Validated on first use, so help and local commands never fail on it.
      const origin = Effect.suspend(() => {
        const value = Option.getOrElse(configured, () => DEFAULT_ORIGIN);
        return URL.canParse(value) && /^https?:$/.test(new URL(value).protocol)
          ? Effect.succeed(new URL(value).origin)
          : Effect.fail(
              new Failure({
                reason: "invalid_config",
                message: "MANUFACT_API_URL isn't an http or https URL.",
                hint: `Unset it to use ${DEFAULT_ORIGIN}.`,
              })
            );
      });

      const log = (line: string) =>
        debug
          ? output.stderr([output.err.faint(`[debug] ${line}`)])
          : Effect.void;

      const connect = Effect.fn("CloudApi.connect")(function* (auth: Auth) {
        const base = yield* origin;
        const host = new URL(base).host;
        const authorize = (request: HttpClientRequest.HttpClientRequest) => {
          switch (auth._tag) {
            case "ApiKey":
              return HttpClientRequest.setHeader(
                request,
                "x-api-key",
                Redacted.value(auth.key)
              );
            case "Bearer":
              return HttpClientRequest.bearerToken(
                request,
                Redacted.value(auth.token)
              );
            case "Anonymous":
              return request;
            // no default
          }
        };
        const stack = httpClient.pipe(
          HttpClient.mapRequest(
            flow(
              HttpClientRequest.prependUrl(base),
              HttpClientRequest.acceptJson,
              HttpClientRequest.setHeader(
                "user-agent",
                `manufact-cli/${VERSION} (${process.platform})`
              ),
              authorize
            )
          ),
          HttpClient.timeout(Duration.seconds(30)),
          HttpClient.transform((effect, request) => {
            const started = Date.now();
            const elapsed = () => `${Date.now() - started}ms`;
            return log(`${request.method} ${request.url}`).pipe(
              Effect.andThen(effect),
              Effect.tap((response) =>
                log(
                  `${response.status} ${request.method} ${request.url} (${elapsed()})`
                )
              ),
              Effect.tapError(() =>
                log(`failed ${request.method} ${request.url} (${elapsed()})`)
              )
            );
          })
        );
        // Only reads retry: replaying a mutation could apply it twice.
        const reads = stack.pipe(
          HttpClient.retryTransient({
            retryOn: "errors-and-responses",
            schedule: Schedule.exponential(Duration.millis(250)),
            times: 3,
          })
        );
        const routed = HttpClient.makeWith<
          never,
          never,
          HttpClientError.HttpClientError,
          never
        >(
          Effect.flatMap((request: HttpClientRequest.HttpClientRequest) =>
            request.method === "GET"
              ? reads.execute(request)
              : stack.execute(request)
          ),
          Effect.succeed
        );
        const attempt =
          (description: Attempt) =>
          <A, E, R>(self: Effect.Effect<A, E, R>) =>
            Effect.mapError(self, (error) =>
              isHandled(error)
                ? toFailure(auth, host, description, error)
                : error
            ) as Effect.Effect<A, Failure | Exclude<E, HandledError>, R>;
        return {
          api: ManufactApi.make(routed),
          host,
          attempt,
        } satisfies CloudClient;
      });

      return CloudApi.of({ connect });
    })
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
