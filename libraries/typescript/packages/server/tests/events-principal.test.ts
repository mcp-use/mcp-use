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

    const alice = await runtime.subscribe("sep", subscribe, user("alice"));
    const bob = await runtime.subscribe("sep", subscribe, user("bob"));
    expect(alice.id).not.toBe(bob.id);

    // Bob unsubscribing removes only his subscription.
    const bobUnsubscribe = await runtime.unsubscribe(
      "sep",
      subscribe,
      user("bob")
    );
    expect(bobUnsubscribe).toEqual({});
    const aliceUnsubscribe = await runtime.unsubscribe(
      "sep",
      subscribe,
      user("alice")
    );
    expect(aliceUnsubscribe).toEqual({});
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
    return runtime.poll(
      "sep",
      { name: "note.created", arguments: {}, ...(cursor && { cursor }) },
      auth
    );
  }

  it("without match, a {} webhook subscription receives every user's events", async () => {
    const { delivered, fetch } = recording();
    const runtime = new EventsRuntime(new Map([["note.created", note]]), {
      fetch,
    });
    await runtime.subscribe("sep", webhook(ALICE_HOOK), user("alice"));
    await runtime.subscribe("sep", webhook(BOB_HOOK), user("bob"));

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
    await runtime.subscribe("sep", webhook(ALICE_HOOK), user("alice"));
    await runtime.subscribe("sep", webhook(BOB_HOOK), user("bob"));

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
    const aliceStart = (await poll(runtime, user("alice"))).cursor;
    const bobStart = (await poll(runtime, user("bob"))).cursor;

    await runtime.emit("note.created", { ownerId: "alice" });

    const alice = await poll(runtime, user("alice"), aliceStart);
    const bob = await poll(runtime, user("bob"), bobStart);
    expect(alice.events.map((e) => e.data)).toEqual([{ ownerId: "alice" }]);
    expect(bob.events).toEqual([]);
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

    const bobSub = runtime.subscribe("sep", webhook(BOB_HOOK), user("bob"));
    await expect(bobSub).rejects.toMatchObject({ code: "forbidden" });
    const aliceSub = await runtime.subscribe(
      "sep",
      webhook(ALICE_HOOK),
      user("alice")
    );
    expect(aliceSub.id).toEqual(expect.any(String));

    await expect(poll(runtime, user("bob"))).rejects.toMatchObject({
      code: "forbidden",
    });
    expect((await poll(runtime, user("alice"))).cursor).toEqual(
      expect.any(String)
    );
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
    const first = await runtime.subscribe(
      "sep",
      webhook(ALICE_HOOK),
      user("alice")
    );
    expect(first.id).toEqual(expect.any(String));

    allowed = false;
    const refresh = runtime.subscribe(
      "sep",
      webhook(ALICE_HOOK),
      user("alice")
    );
    await expect(refresh).rejects.toMatchObject({ code: "forbidden" });

    const result = await runtime.emit("note.created", { ownerId: "alice" });
    expect(result.deliveries).toBe(0);
    expect(delivered).toEqual([]);
    const unsubscribe = runtime.unsubscribe(
      "sep",
      webhook(ALICE_HOOK),
      user("alice")
    );
    await expect(unsubscribe).rejects.toMatchObject({
      code: -32023,
      data: { kind: "subscription" },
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
    await runtime.subscribe("sep", webhook(ALICE_HOOK), user("alice"));

    failing = true;
    const refresh = runtime.subscribe(
      "sep",
      webhook(ALICE_HOOK),
      user("alice")
    );
    await expect(refresh).rejects.toThrow("database unavailable");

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
    const subscription = await runtime.subscribe(
      "sep",
      { ...subscribe, ttlMs },
      user("alice")
    );
    const after = Date.now();
    const at = Date.parse(subscription.refreshBefore);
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

describe("events subscriber identity", () => {
  const auth = (
    clientId: string,
    extra?: Record<string, unknown>
  ): AuthInfo => ({
    token: "token",
    clientId,
    scopes: [],
    ...(extra && { extra }),
  });

  // Stored subscriptions are keyed by the principal, so these strings must not
  // change between releases.
  it.each([
    {
      caller: "a user from one issuer",
      authInfo: auth("shared-client", {
        payload: { iss: "https://a.example.test", sub: "42" },
      }),
      principal: "https://a.example.test|42",
      userId: "42",
    },
    {
      caller: "the same sub from another issuer",
      authInfo: auth("shared-client", {
        payload: { iss: "https://b.example.test", sub: "42" },
      }),
      principal: "https://b.example.test|42",
      userId: "42",
    },
    {
      caller: "a sub that contains a separator",
      authInfo: auth("shared-client", {
        payload: { iss: "https://a.example.test", sub: "auth0|42" },
      }),
      principal: "https://a.example.test|auth0|42",
      userId: "auth0|42",
    },
    {
      caller: "a custom verifier's extra.sub",
      authInfo: auth("shared-client", { sub: "42" }),
      principal: "user:42",
      userId: "42",
    },
    {
      caller: "a mapped user without a sub",
      authInfo: auth("shared-client", { payload: {}, user: { id: "42" } }),
      principal: "user:42",
      userId: "42",
    },
    {
      caller: "a token with no user",
      authInfo: auth("service-client"),
      principal: "client:service-client",
      userId: null,
    },
    {
      caller: "a signed-out caller",
      authInfo: undefined,
      principal: null,
      userId: null,
    },
  ])("identifies $caller", async ({ authInfo, principal, userId }) => {
    const seen: unknown[] = [];
    const runtime = new EventsRuntime(
      new Map([
        [
          "note.created",
          {
            name: "note.created",
            onSubscribe: (c) =>
              void seen.push({ principal: c.principal, userId: c.userId }),
          },
        ],
      ]),
      { fetch: echo }
    );

    await runtime.poll(
      "sep",
      { name: "note.created", arguments: {} },
      authInfo
    );

    expect(seen).toEqual([{ principal, userId }]);
  });

  it.each([
    {
      caller: "a signed-in user",
      authInfo: user("alice"),
      id: "sub_80b690ab29da3558a8cf187986afcad3",
    },
    {
      caller: "a signed-out ChatGPT caller",
      authInfo: undefined,
      id: "sub_d6bb36e321f7fca7675ce4edf794458c",
    },
  ])("keeps the subscription id of $caller", async ({ authInfo, id }) => {
    const runtime = new EventsRuntime(
      new Map([["note.created", { name: "note.created" }]]),
      { fetch: echo }
    );
    const subscription = await runtime.subscribe(
      "chatgpt",
      subscribe,
      authInfo
    );
    expect(subscription.id).toBe(id);
  });
});
