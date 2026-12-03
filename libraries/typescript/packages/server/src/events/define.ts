/**
 * Public types of MCP Events: the ChatGPT (OpenAI) dialect and the official
 * SEP-3415 extension (webhook and poll delivery).
 * The runtime lives in `./runtime.ts` and loads on first use.
 */

import type { StandardSchemaWithJSON } from "@modelcontextprotocol/server";

import type { EventsStore } from "./store.js";

/**
 * How a subscription receives its events.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export type EventDeliveryMode = "webhook" | "poll";

/**
 * Who is subscribing, passed to `onSubscribe` and `match`. Mirrors the
 * official TypeScript SDK's `EventContext`.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EventContext {
  /** The event name. */
  readonly name: string;
  /**
   * The authenticated subscriber, the key subscriptions are stored under:
   * `iss|sub` from an mcp-use OAuth provider, `user:<id>` from a `sub`
   * without an issuer or from the mapped `ctx.auth.user.id`, or
   * `client:<id>` when only the OAuth client is known. `null` for an
   * unauthenticated caller.
   */
  readonly principal: string | null;
  /**
   * The subscriber's user id: the token's `sub` claim, which tools read as
   * `ctx.auth.payload.sub` (with the OAuth Proxy, `<provider>:<subject>`),
   * else the mapped `ctx.auth.user.id`. `null` when the caller is
   * unauthenticated or only its OAuth client is known.
   */
  readonly userId: string | null;
  /** How this subscription's events are delivered. */
  readonly mode: EventDeliveryMode;
}

/**
 * One emitted event, as `match` sees it.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EventOccurrence<D = unknown> {
  /** The event's `eventId`. */
  eventId: string;
  /** ISO 8601 occurrence time. */
  timestamp: string;
  /** The payload, valid against the event's `payloadSchema`. */
  data: D;
}

/**
 * Codes an {@link EventsError} can carry.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export type EventsErrorCode = "forbidden" | "invalidParams";

/**
 * Throw from `onSubscribe` to refuse a subscription or a poll. `forbidden`
 * answers `-32024` (`Forbidden`), `invalidParams` answers `-32602`.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export class EventsError extends Error {
  /**
   * @param code - Which JSON-RPC error the client receives.
   * @param message - The error message sent to the client.
   * @param data - Optional JSON-RPC error `data`.
   */
  constructor(
    readonly code: EventsErrorCode,
    message: string,
    readonly data?: unknown
  ) {
    super(message);
    this.name = "EventsError";
  }
}

/**
 * An event a server publishes, listed by `events/list`.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EventDefinition<
  I extends StandardSchemaWithJSON | undefined = undefined,
  P extends StandardSchemaWithJSON | undefined = undefined,
> {
  /** Event name, for example `message.created`. */
  name: string;
  /** What the event means, shown to users choosing what to monitor. */
  description?: string;
  /** Subscribe `arguments` (filters). Defaults to an empty object. */
  inputSchema?: I;
  /** The event `data`. Emitted data is validated against it. */
  payloadSchema?: P;
  /**
   * Check that `ctx.principal` may subscribe with these arguments, as
   * SEP-3415 requires at subscribe time. Throw an {@link EventsError}
   * (`forbidden`) to refuse. Runs on every webhook `events/subscribe`,
   * including refreshes, before the callback is verified, and on every
   * `events/poll`, since poll keeps no subscription state: keep it cheap.
   * Refusing a refresh deletes the existing subscription, so deliveries stop
   * at once. Throwing anything other than an `EventsError` is an internal
   * error and leaves an existing subscription in place.
   */
  onSubscribe?: (
    ctx: EventContext,
    args: InferEventSchema<I, Record<string, unknown>>
  ) => void | Promise<void>;
  /**
   * Whether an emitted event goes to a subscription. Without it, a
   * subscription matches when every argument whose name is also a top-level
   * field of `data` has an equal value, whoever subscribed. Arguments are
   * chosen by the client, so events that carry one user's data must check
   * the subscriber here, for example
   * `(ctx, e) => e.data.ownerId === ctx.userId`. A throwing `match` skips
   * the event for that subscription and is logged.
   */
  match?: (
    ctx: EventContext,
    event: EventOccurrence<InferEventSchema<P, unknown>>,
    args: InferEventSchema<I, Record<string, unknown>>
  ) => boolean;
}

/**
 * Output type of an event's `inputSchema` or `payloadSchema`, or `Fallback`
 * when the definition has no schema.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export type InferEventSchema<S, Fallback> = S extends StandardSchemaWithJSON
  ? StandardSchemaWithJSON.InferOutput<S>
  : Fallback;

/**
 * Options for {@link EventHandle.emit}.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EmitOptions {
  /** Unique, stable id (`eventId`). Generated when omitted. */
  eventId?: string;
  /** Occurrence time; defaults to now. */
  timestamp?: Date;
}

/**
 * Result of {@link EventHandle.emit}.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EmitResult {
  /** Id of the emitted event: `options.eventId`, or the generated one. */
  eventId: string;
  /** Matching subscriptions a delivery was queued for. */
  deliveries: number;
}

/**
 * Returned by `server.event()`.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EventHandle<P = unknown> {
  /** Event name, as declared in the definition passed to `server.event()`. */
  readonly name: string;
  /**
   * Deliver an event to every matching subscription. Resolves once the
   * deliveries are queued and, normally, after their first attempt (a large
   * backlog is attempted in batches); failed attempts are retried with
   * backoff.
   */
  emit(data: P, options?: EmitOptions): Promise<EmitResult>;
}

/**
 * `ServerConfig.events`.
 *
 * Experimental: MCP Events may change in a minor release.
 *
 * @experimental
 */
export interface EventsOptions {
  /**
   * Subscription storage. Defaults to Redis over Upstash REST when
   * `MCP_USE_PLATFORM_STORAGE_URL` and `_TOKEN` are set, a file under
   * `.mcp-use/state/events/` in `mcp-use dev`, else memory.
   */
  store?: EventsStore;
  /** `nextPollMs` returned by `events/poll`. Default 5000. */
  pollIntervalMs?: number;
  /**
   * Lifetime granted when `ttlMs` is omitted or `null`. Default 24 hours,
   * clamped between 1 minute and 30 days. New and renewed subscriptions
   * always expire; ones stored by older versions with no expiry keep it until
   * renewed or unsubscribed.
   */
  defaultTtlMs?: number;
  /**
   * Allow `http:` and private callback addresses, and webhook subscriptions
   * from unauthenticated clients (official dialect). Development only; the
   * `mcp-use dev` runtime sets `MCP_USE_EVENTS_INSECURE=1`, also when the
   * server is reachable through a tunnel.
   */
  allowInsecureCallbacks?: boolean;
  /**
   * Custom transport for deliveries. Skips the DNS-resolved address check;
   * callback URLs with a literal private IP are still rejected.
   */
  fetch?: typeof fetch;
}

/** @internal */
export type AnyEventDefinition = EventDefinition<
  StandardSchemaWithJSON | undefined,
  StandardSchemaWithJSON | undefined
>;
