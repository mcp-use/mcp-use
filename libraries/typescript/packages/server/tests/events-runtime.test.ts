import { describe, expect, it } from "vitest";
import { EventsRuntime } from "../src/events/runtime.js";
import { memoryEventsStore, type EventsStore } from "../src/events/store.js";
import { postWebhook } from "../src/events/webhook.js";

const NAME = "note.created";
const defs = () => new Map([[NAME, { name: NAME }]]);

const subscribeParams = {
  name: NAME,
  arguments: {},
  delivery: {
    mode: "webhook",
    url: "https://hooks.example.test/notes",
    secret: `whsec_${Buffer.alloc(32, 1).toString("base64")}`,
  },
};

const user = {
  token: "t",
  clientId: "c",
  scopes: [],
  extra: { user: { id: "alice" } },
};

/** A promise and the function that resolves it. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((r) => (open = r));
  return { open, opened };
}

/** Echoes verification challenges; records delivered event ids. */
function recordingFetch(delivered: string[]) {
  const f: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as {
      challenge?: string;
      eventId?: string;
    };
    if (body.challenge !== undefined)
      return new Response(JSON.stringify({ challenge: body.challenge }));
    delivered.push(body.eventId!);
    return new Response("ok");
  };
  return f;
}

async function poll(runtime: EventsRuntime, cursor?: string, args?: unknown) {
  return runtime.poll(
    "sep",
    { name: NAME, arguments: args, ...(cursor && { cursor }) },
    undefined
  );
}

describe("webhook callback address check", () => {
  const ok: typeof fetch = async () => new Response("ok");

  it.each([
    "127.0.0.1",
    "169.254.169.254",
    "[::1]",
    "[::]",
    "[::ffff:127.0.0.1]",
    "[::ffff:7f00:1]",
    "[::ffff:a9fe:a9fe]",
    "[0:0:0:0:0:ffff:a00:1]",
    "[::ffff:0:7f00:1]",
    "[::7f00:1]",
    "[64:ff9b::7f00:1]",
    "[64:ff9b:1::1]",
    "[2002:a9fe:a9fe::1]",
    "[2001::1]",
    "[fe80::1]",
    "[fd12:3456::1]",
    "[ff02::1]",
  ])("rejects %s", async (host) => {
    await expect(
      postWebhook(`https://${host}/hook`, {}, "{}", {
        allowInsecure: false,
        fetch: ok,
      })
    ).rejects.toThrow("non-public");
  });

  it.each([
    "8.8.8.8",
    "[2606:4700:4700::1111]",
    "[::ffff:808:808]",
    "[64:ff9b::808:808]",
  ])("accepts public %s", async (host) => {
    const res = await postWebhook(`https://${host}/hook`, {}, "{}", {
      allowInsecure: false,
      fetch: ok,
    });
    expect(res.status).toBe(200);
  });
});

describe("events delivery queue", () => {
  it("keeps a job queued when the store fails during its attempt", async () => {
    const store = memoryEventsStore();
    let failJobRead = true;
    const flaky: EventsStore = {
      ...store,
      get: async (key) => {
        if (key.startsWith("job:") && failJobRead) {
          failJobRead = false;
          throw new Error("store unavailable");
        }
        return store.get(key);
      },
    };
    const delivered: string[] = [];
    const runtime = new EventsRuntime(defs(), {
      store: flaky,
      fetch: recordingFetch(delivered),
    });
    await runtime.subscribe("sep", subscribeParams, user);

    await runtime.emit(NAME, {}, { eventId: "evt_a" });

    expect(delivered).toEqual([]);
    expect(await store.zrange("queue", 0, -1)).toHaveLength(1);
    runtime.close();
  });
});

describe("events/poll", () => {
  it("does not skip an event whose log entry is written after a later one", async () => {
    const store = memoryEventsStore();
    const hold = gate();
    let holdNext = false;
    const slow: EventsStore = {
      ...store,
      zadd: async (key, score, member) => {
        if (holdNext && key.startsWith("log:")) {
          holdNext = false;
          await hold.opened;
        }
        return store.zadd(key, score, member);
      },
    };
    const runtime = new EventsRuntime(defs(), { store: slow });
    const start = (await poll(runtime)).cursor;

    holdNext = true;
    const inFlight = runtime.emit(NAME, {}, { eventId: "evt_a" });
    await runtime.emit(NAME, {}, { eventId: "evt_b" });
    const during = await poll(runtime, start);
    hold.open();
    await inFlight;
    const after = await poll(runtime, during.cursor);

    const seen = [...during.events, ...after.events].map((e) => e.eventId);
    expect(seen.sort()).toEqual(["evt_a", "evt_b"]);
    runtime.close();
  });

  it("recovers after a failed epoch read", async () => {
    const store = memoryEventsStore();
    let fail = true;
    const flaky: EventsStore = {
      ...store,
      get: async (key) => {
        if (key === "log:epoch" && fail) {
          fail = false;
          throw new Error("store unavailable");
        }
        return store.get(key);
      },
    };
    const runtime = new EventsRuntime(defs(), { store: flaky });

    await expect(poll(runtime)).rejects.toThrow("store unavailable");
    expect((await poll(runtime)).cursor).toEqual(expect.any(String));
    runtime.close();
  });

  it("rejects non-object arguments for an event without inputSchema", async () => {
    const runtime = new EventsRuntime(defs());
    await expect(poll(runtime, undefined, 5)).rejects.toMatchObject({
      code: -32602,
    });
    await expect(poll(runtime, undefined, [1])).rejects.toMatchObject({
      code: -32602,
    });
    expect((await poll(runtime, undefined, {})).cursor).toEqual(
      expect.any(String)
    );
    runtime.close();
  });
});
