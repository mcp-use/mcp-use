import type { AuthInfo } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";
import { EventsError } from "../src/events/define.js";
import { EventsRuntime } from "../src/events/runtime.js";

// Verification echoes the challenge; every other delivery is accepted.
const echo: typeof fetch = async (_url, init) => {
  const body = JSON.parse(String(init?.body)) as { challenge?: string };
  return new Response(JSON.stringify({ challenge: body.challenge }), {
    status: 200,
  });
};

const ctx = () => ({
  request: new Request("https://mcp.example.test/mcp", {
    method: "POST",
    headers: { "mcp-name": "note.created" },
  }),
  legacy: false,
  clientName: null,
});

// The shape mcp-use OAuth providers return: claims under extra.payload, and
// the same OAuth client for both users.
const user = (sub: string): AuthInfo => ({
  token: `token-${sub}`,
  clientId: "shared-client",
  scopes: [],
  extra: {
    payload: { iss: "https://idp.example.test/realms/mcp", sub },
    user: { id: sub },
  },
});

const subscribe = {
  name: "note.created",
  arguments: {},
  delivery: {
    mode: "webhook",
    url: "https://hooks.example.test/notes",
    secret: `whsec_${Buffer.alloc(32, 1).toString("base64")}`,
  },
};

describe("events subscription ownership with OAuth", () => {
  it("gives two users of the same OAuth client separate subscriptions", async () => {
    const runtime = new EventsRuntime(
      new Map([["note.created", { name: "note.created" }]]),
      { fetch: echo }
    );

    const alice = await runtime.handle(
      "events/subscribe",
      subscribe,
      user("alice"),
      ctx()
    );
    const bob = await runtime.handle(
      "events/subscribe",
      subscribe,
      user("bob"),
      ctx()
    );
    const aliceId = (alice.outcome as { result: { id: string } }).result.id;
    const bobId = (bob.outcome as { result: { id: string } }).result.id;
    expect(aliceId).not.toBe(bobId);

    // Bob unsubscribing removes only his subscription.
    const bobUnsubscribe = await runtime.handle(
      "events/unsubscribe",
      subscribe,
      user("bob"),
      ctx()
    );
    expect(bobUnsubscribe.outcome).toEqual({ result: {} });
    const aliceUnsubscribe = await runtime.handle(
      "events/unsubscribe",
      subscribe,
      user("alice"),
      ctx()
    );
    expect(aliceUnsubscribe.outcome).toEqual({ result: {} });
  });
});

describe("events scoped to the subscriber", () => {
  const ALICE_HOOK = "https://hooks.example.test/alice";
  const BOB_HOOK = "https://hooks.example.test/bob";
  const note = { name: "note.created" };

  /** Echoes challenges; records the callback URL of each delivered event. */
  function recording() {
    const delivered: string[] = [];
    const f: typeof fetch = async (url, init) => {
      const body = JSON.parse(String(init?.body)) as { challenge?: string };
      if (body.challenge !== undefined)
        return new Response(JSON.stringify({ challenge: body.challenge }));
      delivered.push(String(url));
      return new Response("ok");
    };
    return { delivered, fetch: f };
  }

  const webhook = (url: string) => ({
    ...subscribe,
    delivery: { ...subscribe.delivery, url },
  });

  async function poll(runtime: EventsRuntime, auth: AuthInfo, cursor?: string) {
    const { outcome } = await runtime.handle(
      "events/poll",
      { name: "note.created", arguments: {}, ...(cursor && { cursor }) },
      auth,
      ctx()
    );
    return outcome as {
      result?: { cursor: string; events: { data: { ownerId: string } }[] };
      error?: { code: number };
    };
  }

  it("without match, a {} webhook subscription receives every user's events", async () => {
    const { delivered, fetch } = recording();
    const runtime = new EventsRuntime(new Map([["note.created", note]]), {
      fetch,
    });
    await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    await runtime.handle(
      "events/subscribe",
      webhook(BOB_HOOK),
      user("bob"),
      ctx()
    );

    const result = await runtime.emit("note.created", { ownerId: "alice" });

    expect(result.deliveries).toBe(2);
    expect(delivered.sort()).toEqual([ALICE_HOOK, BOB_HOOK]);
  });

  it("match on ctx.userId delivers a webhook event only to its owner", async () => {
    const { delivered, fetch } = recording();
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          {
            ...note,
            match: (c, e) =>
              (e.data as { ownerId: string }).ownerId === c.userId,
          },
        ],
      ]),
      { fetch }
    );
    await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    await runtime.handle(
      "events/subscribe",
      webhook(BOB_HOOK),
      user("bob"),
      ctx()
    );

    const result = await runtime.emit("note.created", { ownerId: "alice" });

    expect(result.deliveries).toBe(1);
    expect(delivered).toEqual([ALICE_HOOK]);
  });

  it("match on ctx.userId scopes events/poll to the caller", async () => {
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          {
            ...note,
            match: (c, e) =>
              (e.data as { ownerId: string }).ownerId === c.userId,
          },
        ],
      ]),
      { fetch: echo }
    );
    const aliceStart = (await poll(runtime, user("alice"))).result!.cursor;
    const bobStart = (await poll(runtime, user("bob"))).result!.cursor;

    await runtime.emit("note.created", { ownerId: "alice" });

    const alice = await poll(runtime, user("alice"), aliceStart);
    const bob = await poll(runtime, user("bob"), bobStart);
    expect(alice.result!.events.map((e) => e.data)).toEqual([
      { ownerId: "alice" },
    ]);
    expect(bob.result!.events).toEqual([]);
  });

  it("onSubscribe refuses webhook subscribe and poll with Forbidden", async () => {
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          {
            ...note,
            onSubscribe: (c) => {
              if (c.userId !== "alice")
                throw new EventsError("forbidden", "Not allowed");
            },
          },
        ],
      ]),
      { fetch: echo }
    );

    const bobSub = await runtime.handle(
      "events/subscribe",
      webhook(BOB_HOOK),
      user("bob"),
      ctx()
    );
    const aliceSub = await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    expect((bobSub.outcome as { error: { code: number } }).error.code).toBe(
      -32024
    );
    expect("result" in aliceSub.outcome).toBe(true);

    expect((await poll(runtime, user("bob"))).error?.code).toBe(-32024);
    expect((await poll(runtime, user("alice"))).result).toBeDefined();
  });
  it("a refused webhook refresh deletes the existing subscription", async () => {
    let allowed = true;
    const { delivered, fetch } = recording();
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          {
            ...note,
            onSubscribe: () => {
              if (!allowed) throw new EventsError("forbidden", "Revoked");
            },
          },
        ],
      ]),
      { fetch }
    );
    const first = await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    expect("result" in first.outcome).toBe(true);

    allowed = false;
    const refresh = await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    expect((refresh.outcome as { error: { code: number } }).error.code).toBe(
      -32024
    );

    const result = await runtime.emit("note.created", { ownerId: "alice" });
    expect(result.deliveries).toBe(0);
    expect(delivered).toEqual([]);
    const unsubscribe = await runtime.handle(
      "events/unsubscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    expect(unsubscribe.outcome).toEqual({
      error: {
        code: -32023,
        message: "Subscription not found",
        data: { kind: "subscription" },
      },
    });
  });

  it("an onSubscribe failure that is not a refusal keeps the subscription", async () => {
    let failing = false;
    const { delivered, fetch } = recording();
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          {
            ...note,
            onSubscribe: () => {
              if (failing) throw new Error("database unavailable");
            },
          },
        ],
      ]),
      { fetch }
    );
    await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );

    failing = true;
    const refresh = await runtime.handle(
      "events/subscribe",
      webhook(ALICE_HOOK),
      user("alice"),
      ctx()
    );
    expect(refresh.outcome).toEqual({
      error: { code: -32603, message: "database unavailable" },
    });

    const result = await runtime.emit("note.created", { ownerId: "alice" });
    expect(result.deliveries).toBe(1);
    expect(delivered).toEqual([ALICE_HOOK]);
  });

  it("uses the mapped user id when the token payload has no sub", async () => {
    const seen: (string | null)[] = [];
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          { ...note, onSubscribe: (c) => void seen.push(c.userId) },
        ],
      ]),
      { fetch: echo }
    );
    const mapped = (id: string): AuthInfo => ({
      token: `token-${id}`,
      clientId: "shared-client",
      scopes: [],
      extra: { payload: {}, user: { id } },
    });
    await poll(runtime, mapped("alice"));
    await poll(runtime, mapped("bob"));
    expect(seen).toEqual(["alice", "bob"]);
  });
});

describe("events subscription lifetime", () => {
  const DAY = 24 * 60 * 60 * 1000;

  async function refreshBefore(ttlMs: unknown, defaultTtlMs?: number) {
    const runtime = new EventsRuntime(
      new Map([["note.created", { name: "note.created" }]]),
      { fetch: echo, ...(defaultTtlMs !== undefined && { defaultTtlMs }) }
    );
    const before = Date.now();
    const { outcome } = await runtime.handle(
      "events/subscribe",
      { ...subscribe, ttlMs },
      user("alice"),
      ctx()
    );
    const after = Date.now();
    const at = Date.parse(
      (outcome as { result: { refreshBefore: string } }).result.refreshBefore
    );
    return { at, before, after };
  }

  it("grants the default lifetime to ttlMs: null", async () => {
    const { at, before, after } = await refreshBefore(null);
    expect(at).toBeGreaterThanOrEqual(before + DAY);
    expect(at).toBeLessThanOrEqual(after + DAY);
  });

  it("clamps events.defaultTtlMs between 1 minute and 30 days", async () => {
    const short = await refreshBefore(null, 1000);
    expect(short.at).toBeGreaterThanOrEqual(short.before + 60_000);
    expect(short.at).toBeLessThanOrEqual(short.after + 60_000);

    const long = await refreshBefore(undefined, 365 * DAY);
    expect(long.at).toBeGreaterThanOrEqual(long.before + 30 * DAY);
    expect(long.at).toBeLessThanOrEqual(long.after + 30 * DAY);
  });

  it("grants events.defaultTtlMs to ttlMs: null", async () => {
    const { at, before, after } = await refreshBefore(null, 2 * 60 * 60 * 1000);
    expect(at).toBeGreaterThanOrEqual(before + 2 * 60 * 60 * 1000);
    expect(at).toBeLessThanOrEqual(after + 2 * 60 * 60 * 1000);
  });
});
