// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost:3000/inspector"}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EventsSubscriptions,
  type OwnSubscription,
} from "../../src/client/utils/eventsSubscriptions";

const SERVER = "srv";
const STORAGE_KEY = `mcp-use:events-inbox:${SERVER}`;
const OLD_PATH = "/inspector/api/events/inboxes/old/deliveries";
const NEW_PATH = "/inspector/api/events/inboxes/new/deliveries";
const OLD_URL = `http://localhost:3000${OLD_PATH}`;
const LOST =
  "The Inspector's webhook inbox is gone (the Inspector restarted), so this subscription no longer receives deliveries. Unsubscribe and subscribe again.";

const savedSub: OwnSubscription = {
  key: "webhook-sub-1",
  id: "sub-1",
  mode: "webhook",
  name: "order.created",
  arguments: { region: "eu" },
  createdAt: "2026-12-01T00:00:00.000Z",
  callbackUrl: OLD_URL,
  refreshBefore: null,
  cursor: null,
  polled: [],
};

function storeInbox(id: string, path: string, subs: OwnSubscription[]) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ id, secret: `whsec_${id}`, path, subs })
  );
}

function stored() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

/** Status the Inspector answers for each inbox id; a thrown Error is a network failure. */
let inboxStatus: Record<string, number | Error>;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const fetchMock = vi.fn(
  async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST" && url.endsWith("/events/inboxes"))
      return json(201, { id: "new", secret: "whsec_new", path: NEW_PATH });
    const id = url.split("/events/inboxes/")[1];
    const status = inboxStatus[id] ?? 404;
    if (status instanceof Error) throw status;
    return json(status, { deliveries: [] });
  }
);

function sessionWith(request: (method: string, params: unknown) => unknown) {
  return { request: vi.fn(async (m: string, p: unknown) => request(m, p)) };
}

/** Let pending fetches and their follow-ups settle. */
async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
  inboxStatus = {};
  fetchMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("restoring the stored webhook inbox", () => {
  it("keeps saved rows as lost when the inbox is gone, and they can be unsubscribed", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    const session = sessionWith(() => ({}));
    const c = new EventsSubscriptions(SERVER);
    const release = c.resume(session);
    await settle();

    expect(c.state.subs).toHaveLength(1);
    expect(c.state.subs[0]).toMatchObject({
      key: "webhook-sub-1",
      error: LOST,
    });
    // Still stored, so a reload before unsubscribing does not lose it.
    expect(stored().subs.map((s: OwnSubscription) => s.key)).toEqual([
      "webhook-sub-1",
    ]);

    await c.unsubscribe(c.state.subs[0]);
    expect(session.request).toHaveBeenCalledWith("events/unsubscribe", {
      _meta: expect.any(Object),
      name: "order.created",
      arguments: { region: "eu" },
      delivery: { mode: "webhook", url: OLD_URL },
    });
    expect(c.state.subs).toEqual([]);
    expect(stored()).toBeNull();
    release();
  });

  it("shows saved rows with an error on a temporary failure, then restores them on retry", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    inboxStatus.old = 503;
    const c = new EventsSubscriptions(SERVER);
    const release = c.resume(sessionWith(() => ({})));
    await settle();

    expect(c.state.inbox).toBeUndefined();
    expect(c.state.subs[0].key).toBe("webhook-sub-1");
    expect(c.state.subs[0].error).toBe(
      "Couldn't reach the Inspector's webhook inbox (HTTP 503). Retrying."
    );
    // The inbox may still exist: no new one replaces it.
    await expect(c.ensureInbox()).rejects.toThrow("HTTP 503");
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === "POST")
    ).toBe(false);
    // The temporary error is never stored.
    expect(stored().subs[0].error).toBeUndefined();

    inboxStatus.old = 200;
    await vi.advanceTimersByTimeAsync(5000);
    await settle();

    expect(c.state.inbox?.id).toBe("old");
    expect(c.state.inboxError).toBeNull();
    expect(c.state.subs).toHaveLength(1);
    expect(c.state.subs[0].error).toBeUndefined();
    release();
  });

  it("treats a network error like a temporary failure", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    inboxStatus.old = new TypeError("Failed to fetch");
    const c = new EventsSubscriptions(SERVER);
    const release = c.resume(sessionWith(() => ({})));
    await settle();

    expect(c.state.subs[0].error).toBe(
      "Couldn't reach the Inspector's webhook inbox (Failed to fetch). Retrying."
    );
    expect(stored().subs).toHaveLength(1);
    release();
  });
});

describe("unsubscribing", () => {
  it("removes the row when the server answers not-found (-32023)", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    inboxStatus.old = 200;
    const c = new EventsSubscriptions(SERVER);
    const release = c.resume(
      sessionWith(() => {
        throw Object.assign(new Error("Subscription not found"), {
          code: -32023,
        });
      })
    );
    await settle();

    await c.unsubscribe(c.state.subs[0]);
    expect(c.state.subs).toEqual([]);
    expect(stored().subs).toEqual([]);
    release();
  });

  it("keeps the row on any other error", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    inboxStatus.old = 200;
    const c = new EventsSubscriptions(SERVER);
    const release = c.resume(
      sessionWith(() => {
        throw Object.assign(new Error("Forbidden"), { code: -32003 });
      })
    );
    await settle();

    await expect(c.unsubscribe(c.state.subs[0])).rejects.toThrow("Forbidden");
    expect(c.state.subs).toHaveLength(1);
    release();
  });
});

describe("unsubscribing while disconnected", () => {
  it("refuses and keeps the webhook row", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    inboxStatus.old = 200;
    const c = new EventsSubscriptions(SERVER);
    const release = c.resume(sessionWith(() => ({})));
    await settle();
    release();

    await expect(c.unsubscribe(c.state.subs[0])).rejects.toThrow(
      "Not connected"
    );
    expect(c.state.subs).toHaveLength(1);
    expect(stored().subs.map((s: OwnSubscription) => s.key)).toEqual([
      "webhook-sub-1",
    ]);
  });
});

describe("a lost subscription stored under a new inbox", () => {
  it("still shows as lost after a reload", async () => {
    storeInbox("old", OLD_PATH, [savedSub]);
    const first = new EventsSubscriptions(SERVER);
    const releaseFirst = first.resume(sessionWith(() => ({})));
    await settle();
    expect(first.state.subs[0].error).toBe(LOST);

    inboxStatus.new = 200;
    await first.ensureInbox();
    expect(stored().id).toBe("new");
    expect(stored().subs[0]).toMatchObject({
      key: "webhook-sub-1",
      callbackUrl: OLD_URL,
      error: LOST,
    });
    releaseFirst();

    const reloaded = new EventsSubscriptions(SERVER);
    const release = reloaded.resume(sessionWith(() => ({})));
    await settle();
    expect(reloaded.state.inbox?.id).toBe("new");
    expect(reloaded.state.subs[0]).toMatchObject({
      key: "webhook-sub-1",
      error: LOST,
    });
    release();
  });
});
