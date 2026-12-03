import type { McpServer } from "@mcp-use/client/react";
import {
  pollEvents,
  subscribeEvent,
  unsubscribeEvent,
  type EventEnvelope,
  type EventsRequester,
} from "@mcp-use/client/events";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { inspectorApi } from "./basePath";
import { eventsSessionOf } from "./eventsCatalog";
import { supportsEvents } from "./eventsProtocol";

/** How a subscription receives its events. */
export type DeliveryMode = "webhook" | "poll";

/** A POST the Inspector's webhook inbox received. */
export interface InboxDelivery {
  receivedAt: string;
  webhookId: string | null;
  subscriptionId: string | null;
  verified: boolean;
  kind: "verification" | "event";
  headers?: Record<string, string>;
  body: unknown;
}

/** One delivery shown under a subscription (webhook POST or poll result). */
export interface Delivery {
  key: string;
  receivedAt: string;
  label: string;
  verified?: boolean;
  headers?: Record<string, string>;
  body: unknown;
}

/** A subscription this Inspector made. */
export interface OwnSubscription {
  key: string;
  /** Server id (webhook) or null (poll). */
  id: string | null;
  mode: DeliveryMode;
  name: string;
  arguments: Record<string, unknown>;
  createdAt: string;
  /** Webhook only: the callback URL it was made with, needed to unsubscribe. */
  callbackUrl?: string;
  refreshBefore: string | null;
  cursor: string | null;
  polled: Delivery[];
  /** The last poll reported `truncated`: events may have been missed. */
  truncated?: boolean;
  error?: string;
}

/** A server's subscriptions and deliveries, kept outside the Events tab. */
export interface EventsSubscriptionsState {
  inbox?: { id: string; secret: string; url: string };
  inboxError: string | null;
  subs: OwnSubscription[];
  inboxDeliveries: InboxDelivery[];
  /** Subscriptions whose deliveries are shown expanded. */
  expanded: ReadonlySet<string>;
  /** The event selected in the tab, kept when the tab remounts. */
  selectedName: string | null;
}

/** Deliveries kept per poll subscription and from the webhook inbox. */
const MAX_DELIVERIES = 200;
/** Poll timer tick; each subscription waits for the server's `nextPollMs`. */
const POLL_TICK_MS = 1000;
const MIN_POLL_MS = 1000;
const MAX_POLL_MS = 30_000;
const INBOX_EVERY_MS = 1500;
const INBOX_LOST =
  "The Inspector's webhook inbox is gone (the Inspector restarted), so this subscription no longer receives deliveries. Unsubscribe and subscribe again.";
/** First retry delay when the stored inbox can't be checked; doubles up to the max. */
const RESTORE_RETRY_MS = 2000;
const MAX_RESTORE_RETRY_MS = 30_000;
/** `events/unsubscribe` error in the official dialect: no such subscription. */
const SUBSCRIPTION_NOT_FOUND = -32023;

const EMPTY: EventsSubscriptionsState = {
  inboxError: null,
  subs: [],
  inboxDeliveries: [],
  expanded: new Set(),
  selectedName: null,
};

interface StoredInbox {
  id: string;
  secret: string;
  path: string;
  subs: OwnSubscription[];
}

/** The inbox part of a stored record, without its subscriptions. */
type InboxRecord = Omit<StoredInbox, "subs">;

/** Read the persisted inbox for a server; undefined when absent or invalid. */
function readStoredInbox(key: string): StoredInbox | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return undefined;
    const v = JSON.parse(raw) as Partial<StoredInbox>;
    if (
      typeof v.id !== "string" ||
      typeof v.secret !== "string" ||
      typeof v.path !== "string"
    )
      return undefined;
    return {
      id: v.id,
      secret: v.secret,
      path: v.path,
      subs: Array.isArray(v.subs)
        ? v.subs.filter(
            (s) =>
              s &&
              s.mode === "webhook" &&
              typeof s.id === "string" &&
              typeof s.name === "string"
          )
        : [],
    };
  } catch {
    return undefined;
  }
}

function removeStoredInbox(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable: nothing was stored.
  }
}

function writeStoredInbox(key: string, value: StoredInbox): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private mode, quota): the inbox lasts this page only.
  }
}

/** A unique local key; `crypto.randomUUID` needs a secure context. */
function localKey(): string {
  return typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const listeners = new Set<() => void>();
function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * One server's events subscriptions: the webhook inbox, the poll loop and
 * the deliveries. Lives for the page, like the connection's tools list, so
 * the Events tab can unmount and remount without losing anything. Loops run
 * while some runner holds the connected server (`resume`), and stop on
 * disconnect or once no runner holds it; poll cursors are kept, so polling
 * picks up where it left off.
 */
export class EventsSubscriptions {
  state: EventsSubscriptionsState = EMPTY;
  #session: EventsRequester | undefined;
  /**
   * The inbox the stored subscriptions belong to: the one in use, or, while
   * none is, the stored one being checked or found gone. Webhook rows are
   * persisted under it, so they survive a reload until they are unsubscribed.
   */
  #record: InboxRecord | undefined;
  /** `#record` is known to be gone from the Inspector server. */
  #recordLost = false;
  /**
   * Rows shown from storage before their inbox was confirmed. They are
   * replaced by the stored rows once it is, and their temporary error is
   * never persisted.
   */
  readonly #unconfirmed = new Set<string>();
  #restoreRetry: ReturnType<typeof setTimeout> | undefined;
  #restoreRetryMs = RESTORE_RETRY_MS;
  #restoring: Promise<void> | undefined;
  #creating: Promise<void> | undefined;
  #pollTimer: ReturnType<typeof setInterval> | undefined;
  #inboxTimer: ReturnType<typeof setInterval> | undefined;
  readonly #inFlight = new Set<string>();
  /** When each poll subscription may poll next (server's `nextPollMs`). */
  readonly #nextPollAt = new Map<string, number>();
  /**
   * Bumped whenever the session changes. A poll answered for an older
   * session is dropped, and its in-flight slot is no longer held.
   */
  #epoch = 0;
  /** Bumped when a restore is restarted, so an older one never adopts. */
  #restoreGen = 0;
  #runners: { session: EventsRequester }[] = [];
  readonly #storageKey: string;

  constructor(serverId: string) {
    this.#storageKey = `mcp-use:events-inbox:${serverId}`;
  }

  #set(patch: Partial<EventsSubscriptionsState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of listeners) l();
  }

  #setSubs(update: (subs: OwnSubscription[]) => OwnSubscription[]): void {
    this.#set({ subs: update(this.state.subs) });
    this.#persist();
    this.#syncInboxLoop();
  }

  /**
   * Start the loops with this session, and return the release. Several
   * runners (the layout and the tab) can hold the same server: the loops run
   * once, with the newest session, until every runner has released.
   */
  resume(session: EventsRequester): () => void {
    const runner = { session };
    this.#runners.push(runner);
    this.#useSession(session);
    // Only an inbox this browser already has is restored here; a new one is
    // created when the Events tab needs it (`ensureInbox`).
    void this.#restoreInbox();
    // One poll timer per server: a second resume never starts another loop.
    this.#pollTimer ??= setInterval(() => this.#pollAll(), POLL_TICK_MS);
    this.#syncInboxLoop();
    return () => {
      this.#runners = this.#runners.filter((r) => r !== runner);
      const latest = this.#runners[this.#runners.length - 1];
      if (latest) {
        this.#useSession(latest.session);
        return;
      }
      // Nobody runs this server: stop; subscriptions and cursors are kept.
      this.#useSession(undefined);
      if (this.#pollTimer) clearInterval(this.#pollTimer);
      this.#pollTimer = undefined;
      this.#syncInboxLoop();
    };
  }

  #useSession(session: EventsRequester | undefined): void {
    if (session === this.#session) return;
    this.#session = session;
    this.#epoch++;
    this.#inFlight.clear();
    // A new session may be a reconnect after the Inspector restarted.
    if (session) {
      this.#restoring = undefined;
      this.#restoreGen++;
      this.#restoreRetryMs = RESTORE_RETRY_MS;
    }
    if (this.#restoreRetry) clearTimeout(this.#restoreRetry);
    this.#restoreRetry = undefined;
  }

  setSelected(name: string | null): void {
    this.#set({ selectedName: name });
  }

  toggleExpanded(key: string): void {
    const next = new Set(this.state.expanded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.#set({ expanded: next });
  }

  #expand(key: string): void {
    if (!this.state.expanded.has(key))
      this.#set({ expanded: new Set(this.state.expanded).add(key) });
  }

  // Reuse this server's webhook inbox across page loads (kept in
  // localStorage), so webhook subscriptions made earlier stay visible and can
  // be unsubscribed. Inboxes live in the Inspector server's memory: when the
  // stored one is gone, its subscriptions are still listed, with an error, so
  // they can be unsubscribed on the MCP server; `ensureInbox` makes a new
  // inbox when the Events tab needs it. When the stored inbox can't be
  // checked, its subscriptions are listed with that error and the check is
  // retried.
  #restoreInbox(): Promise<void> {
    const gen = this.#restoreGen;
    this.#restoring ??= (async () => {
      if (this.state.inbox) {
        await this.#checkInbox(this.state.inbox.id);
        return;
      }
      if (this.#recordLost) return;
      const stored = readStoredInbox(this.#storageKey);
      if (!stored) return;
      this.#record = {
        id: stored.id,
        secret: stored.secret,
        path: stored.path,
      };
      let r: Response;
      try {
        r = await fetch(inspectorApi(`events/inboxes/${stored.id}`));
        if (r.status !== 404 && !r.ok) throw new Error(`HTTP ${r.status}`);
      } catch (e) {
        if (gen === this.#restoreGen && !this.state.inbox)
          this.#showStored(stored, (e as Error).message);
        throw e;
      }
      // A newer restore, or an inbox made meanwhile, wins over this answer.
      if (gen !== this.#restoreGen || this.state.inbox) return;
      if (r.status === 404) {
        this.#recordLost = true;
        this.#showStored(stored, INBOX_LOST);
        return;
      }
      this.#restoreRetryMs = RESTORE_RETRY_MS;
      this.#adopt(stored);
    })().catch((e: Error) => {
      if (gen !== this.#restoreGen) return;
      this.#restoring = undefined;
      this.#set({ inboxError: `inbox: ${e.message}` });
      this.#scheduleRestoreRetry();
    });
    return this.#restoring;
  }

  /** Check the stored inbox again later, while some runner is connected. */
  #scheduleRestoreRetry(): void {
    if (!this.#session || this.#restoreRetry) return;
    const delay = this.#restoreRetryMs;
    this.#restoreRetryMs = Math.min(MAX_RESTORE_RETRY_MS, delay * 2);
    this.#restoreRetry = setTimeout(() => {
      this.#restoreRetry = undefined;
      if (this.#session) void this.#restoreInbox();
    }, delay);
  }

  /**
   * List the stored webhook subscriptions while their inbox is not in use,
   * each with `error`, so they can still be unsubscribed. A transient error
   * (anything but `INBOX_LOST`) marks the rows unconfirmed.
   */
  #showStored(stored: StoredInbox, error: string): void {
    const transient = error !== INBOX_LOST;
    const message = transient
      ? `Couldn't reach the Inspector's webhook inbox (${error}). Retrying.`
      : INBOX_LOST;
    const url = `${window.location.origin}${stored.path}`;
    const saved = new Map(stored.subs.map((s) => [s.key, s]));
    this.#setSubs((all) => {
      const next = all.map((s) =>
        this.#unconfirmed.has(s.key) || (!transient && s.mode === "webhook")
          ? { ...s, callbackUrl: s.callbackUrl ?? url, error: message }
          : s
      );
      for (const s of saved.values()) {
        if (next.some((a) => a.key === s.key)) continue;
        next.push({
          ...s,
          callbackUrl: s.callbackUrl ?? url,
          polled: [],
          error: message,
        });
        if (transient) this.#unconfirmed.add(s.key);
      }
      if (!transient) this.#unconfirmed.clear();
      return next;
    });
  }

  /**
   * The webhook inbox, created if this browser has none for the server yet.
   * Called when the Events tab shows webhook delivery and on a webhook
   * subscribe, so merely connecting never takes one of the Inspector's
   * limited inboxes.
   */
  async ensureInbox(): Promise<NonNullable<EventsSubscriptionsState["inbox"]>> {
    await this.#restoreInbox();
    // The stored inbox may still exist and receive its subscriptions'
    // deliveries: never replace it until it is known to be gone.
    if (!this.state.inbox && this.#record && !this.#recordLost)
      throw new Error(this.state.inboxError ?? "inbox: not checked yet");
    if (!this.state.inbox) {
      this.#creating ??= (async () => {
        const r = await fetch(inspectorApi("events/inboxes"), {
          method: "POST",
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const b = (await r.json()) as {
          id: string;
          secret: string;
          path: string;
        };
        this.#adopt({ id: b.id, secret: b.secret, path: b.path, subs: [] });
      })()
        .catch((e: Error) => {
          this.#set({ inboxError: `inbox: ${e.message}` });
          throw e;
        })
        .finally(() => {
          this.#creating = undefined;
        });
      await this.#creating;
    }
    return this.state.inbox!;
  }

  #adopt(found: StoredInbox): void {
    this.#record = { id: found.id, secret: found.secret, path: found.path };
    this.#recordLost = false;
    if (this.#restoreRetry) clearTimeout(this.#restoreRetry);
    this.#restoreRetry = undefined;
    const saved = found.subs;
    // Rows shown before the inbox was confirmed give way to the stored ones.
    const unconfirmed = new Set(this.#unconfirmed);
    this.#unconfirmed.clear();
    this.#set({
      inbox: {
        id: found.id,
        secret: found.secret,
        url: `${window.location.origin}${found.path}`,
      },
      inboxError: null,
    });
    this.#setSubs((all) => {
      const kept = all.filter((a) => !unconfirmed.has(a.key));
      return [
        ...kept,
        ...saved.filter((s) => !kept.some((a) => a.key === s.key)),
      ];
    });
  }

  /** On reconnect, make sure the inbox in use still exists. */
  async #checkInbox(id: string): Promise<void> {
    const r = await fetch(inspectorApi(`events/inboxes/${id}`));
    if (r.status === 404) return this.#inboxLost(id);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    this.#restoreRetryMs = RESTORE_RETRY_MS;
    if (this.state.inboxError) this.#set({ inboxError: null });
  }

  // The Inspector server restarted or evicted the inbox: its webhook
  // subscriptions point at a dead callback. Keep them listed with an error so
  // they can still be unsubscribed; the next `ensureInbox` makes a new inbox.
  #inboxLost(id: string): void {
    if (this.state.inbox?.id !== id) return;
    // Keep the record, now known lost, so the rows stay stored until they
    // are unsubscribed or a new inbox takes them over.
    this.#recordLost = true;
    this.#restoring = undefined;
    const lostUrl = this.state.inbox.url;
    this.#set({ inbox: undefined });
    this.#setSubs((all) =>
      all.map((s) =>
        s.mode === "webhook"
          ? { ...s, callbackUrl: s.callbackUrl ?? lostUrl, error: INBOX_LOST }
          : s
      )
    );
  }

  /**
   * Persist the inbox and its webhook subscriptions for the next page load.
   * A lost subscription keeps its error, so it still shows as lost after a
   * reload, also once it is stored under a new inbox. An inbox that is not
   * in use is forgotten once none of its subscriptions are left.
   */
  #persist(): void {
    const record = this.#record;
    if (!record) return;
    const subs = this.state.subs
      .filter((s) => s.mode === "webhook" && !this.#unconfirmed.has(s.key))
      .map((s) => ({ ...s, polled: [] }));
    const unconfirmedLeft = this.state.subs.some((s) =>
      this.#unconfirmed.has(s.key)
    );
    if (!this.state.inbox && subs.length === 0 && !unconfirmedLeft) {
      removeStoredInbox(this.#storageKey);
      this.#record = undefined;
      this.#recordLost = false;
      return;
    }
    // While the stored inbox is unconfirmed its stored rows stay as they are.
    if (!this.state.inbox && unconfirmedLeft) {
      const stored = readStoredInbox(this.#storageKey);
      const left = (stored?.subs ?? []).filter((s) =>
        this.state.subs.some((a) => a.key === s.key)
      );
      writeStoredInbox(this.#storageKey, {
        ...record,
        subs: [
          ...subs,
          ...left.filter((s) => !subs.some((a) => a.key === s.key)),
        ],
      });
      return;
    }
    writeStoredInbox(this.#storageKey, { ...record, subs });
  }

  // Fetch the inbox only while connected, a webhook subscription exists and
  // the page is visible.
  #syncInboxLoop(): void {
    const want =
      this.#session !== undefined &&
      this.state.inbox !== undefined &&
      this.state.subs.some((s) => s.mode === "webhook");
    if (want && !this.#inboxTimer) {
      this.#inboxTimer = setInterval(() => this.#fetchInbox(), INBOX_EVERY_MS);
    } else if (!want && this.#inboxTimer) {
      clearInterval(this.#inboxTimer);
      this.#inboxTimer = undefined;
    }
  }

  #fetchInbox(): void {
    const inbox = this.state.inbox;
    if (!inbox || document.visibilityState === "hidden") return;
    fetch(inspectorApi(`events/inboxes/${inbox.id}`))
      .then(async (r) => {
        if (r.status === 404) return this.#inboxLost(inbox.id);
        if (!r.ok) return;
        const b = (await r.json()) as { deliveries?: InboxDelivery[] };
        if (this.state.inbox?.id !== inbox.id) return;
        this.#set({
          inboxDeliveries: (b.deliveries ?? []).slice(-MAX_DELIVERIES * 5),
        });
      })
      .catch(() => undefined);
  }

  // Poll each poll subscription when the server's suggested `nextPollMs`
  // has passed, and again at once while it reports `hasMore`. At most one
  // request in flight per subscription, so a slow response can never land
  // after a newer one and move the cursor backwards.
  #pollAll(): void {
    const now = Date.now();
    for (const sub of this.state.subs) {
      if (sub.mode !== "poll") continue;
      if ((this.#nextPollAt.get(sub.key) ?? 0) > now) continue;
      this.#pollOne(sub.key);
    }
  }

  #pollOne(key: string): void {
    const session = this.#session;
    const sub = this.state.subs.find((s) => s.key === key);
    if (!session || !sub || this.#inFlight.has(key)) return;
    const epoch = this.#epoch;
    this.#inFlight.add(key);
    pollEvents(session, {
      name: sub.name,
      arguments: sub.arguments,
      cursor: sub.cursor,
    })
      .then((result) => {
        if (epoch !== this.#epoch) return;
        const received = new Date().toISOString();
        const newestFirst: Delivery[] = result.events
          .map((ev: EventEnvelope) => ({
            key: `${key}-${ev.eventId}`,
            receivedAt: received,
            label: `${ev.name} · ${ev.eventId}`,
            body: ev,
          }))
          .reverse();
        this.#nextPollAt.set(
          key,
          result.hasMore
            ? 0
            : Date.now() +
                Math.min(
                  MAX_POLL_MS,
                  Math.max(MIN_POLL_MS, result.nextPollMs || 0)
                )
        );
        this.#setSubs((all) =>
          all.map((s) =>
            s.key === key
              ? {
                  ...s,
                  cursor: result.cursor,
                  error: undefined,
                  truncated: result.truncated,
                  polled: [...newestFirst, ...s.polled].slice(
                    0,
                    MAX_DELIVERIES
                  ),
                }
              : s
          )
        );
      })
      .catch((e: Error) => {
        if (epoch !== this.#epoch) return;
        this.#nextPollAt.set(key, Date.now() + MIN_POLL_MS * 3);
        this.#setSubs((all) =>
          all.map((s) => (s.key === key ? { ...s, error: e.message } : s))
        );
      })
      .finally(() => {
        if (epoch !== this.#epoch) return;
        this.#inFlight.delete(key);
        if (this.#nextPollAt.get(key) === 0) this.#pollOne(key);
      });
  }

  async subscribe(
    args: Record<string, unknown>,
    name: string,
    how: DeliveryMode
  ): Promise<void> {
    const session = this.#session;
    if (!session) throw new Error("Not connected");
    const now = new Date().toISOString();
    if (how === "poll") {
      const first = await pollEvents(session, { name, arguments: args });
      const key = `poll-${localKey()}`;
      this.#nextPollAt.set(
        key,
        first.hasMore
          ? 0
          : Date.now() +
              Math.min(
                MAX_POLL_MS,
                Math.max(MIN_POLL_MS, first.nextPollMs || 0)
              )
      );
      this.#setSubs((all) => [
        {
          key,
          id: null,
          mode: "poll",
          name,
          arguments: args,
          createdAt: now,
          refreshBefore: null,
          cursor: first.cursor,
          polled: [],
        },
        ...all,
      ]);
      this.#expand(key);
      return;
    }
    const inbox = await this.ensureInbox();
    const result = await subscribeEvent(session, {
      name,
      arguments: args,
      url: inbox.url,
      secret: inbox.secret,
    });
    this.#setSubs((all) => {
      const existing = all.find((s) => s.id === result.id);
      const next: OwnSubscription = {
        key: existing?.key ?? `webhook-${result.id}`,
        id: result.id,
        mode: "webhook",
        name,
        arguments: args,
        createdAt: existing?.createdAt ?? now,
        callbackUrl: inbox.url,
        refreshBefore: result.refreshBefore,
        cursor: result.cursor,
        polled: [],
      };
      return [next, ...all.filter((s) => s.id !== result.id)];
    });
    this.#expand(`webhook-${result.id}`);
  }

  async unsubscribe(sub: OwnSubscription): Promise<void> {
    const url = sub.callbackUrl ?? this.state.inbox?.url;
    if (sub.mode === "webhook" && url) {
      // Never drop a row that may still be live on the server.
      if (!this.#session) throw new Error("Not connected");
      try {
        await unsubscribeEvent(this.#session, {
          name: sub.name,
          arguments: sub.arguments,
          url,
        });
      } catch (e) {
        // Already gone (expired, or removed elsewhere): the goal is met.
        if ((e as { code?: unknown }).code !== SUBSCRIPTION_NOT_FOUND) throw e;
      }
    }
    this.#nextPollAt.delete(sub.key);
    this.#unconfirmed.delete(sub.key);
    this.#setSubs((all) => all.filter((s) => s.key !== sub.key));
  }
}

const controllers = new Map<string, EventsSubscriptions>();

function controllerFor(id: string): EventsSubscriptions {
  let c = controllers.get(id);
  if (!c) {
    c = new EventsSubscriptions(id);
    controllers.set(id, c);
  }
  return c;
}

/**
 * Runs a server's events loops while it is connected and this hook is
 * mounted. The Inspector's layout calls it for the selected server, so
 * polling continues on every tab; the Events tab calls it too, so an embedder
 * that only renders the tab still gets the loops. Several callers share one
 * loop per server.
 */
export function useEventsSubscriptionsRunner(
  server: McpServer | undefined
): void {
  const id = server?.id;
  const ready = server?.state === "ready" && supportsEvents(server);
  const session = ready ? eventsSessionOf(server) : undefined;
  useEffect(() => {
    if (!id || !session) return;
    return controllerFor(id).resume(session);
  }, [id, session]);
}

/** A server's subscriptions and the actions on them, for the Events tab. */
export function useEventsSubscriptions(server: McpServer) {
  const c = useMemo(() => controllerFor(server.id), [server.id]);
  const state = useSyncExternalStore(
    subscribeStore,
    () => c.state,
    () => EMPTY
  );
  return { state, controller: c };
}
