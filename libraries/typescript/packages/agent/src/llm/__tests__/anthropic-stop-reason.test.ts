import { afterEach, describe, expect, it, vi } from "vitest";

import { chat, streamChat } from "../providers/anthropic.js";

const BASE_PARAMS = {
  config: {
    provider: "anthropic" as const,
    model: "claude-test",
    apiKey: "test-key",
  },
  messages: [{ role: "user" as const, content: "hello" }],
};

function sseResponse(events: unknown[]) {
  const sse = events
    .map((event) => `data: ${JSON.stringify(event)}\n\n`)
    .join("");
  return new Response(sse, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("Anthropic stop_reason handling", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("emits an error event when streamChat ends with stop_reason refusal and stop_details", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          {
            type: "message_start",
            message: { usage: { input_tokens: 10, output_tokens: 0 } },
          },
          {
            type: "message_delta",
            delta: {
              stop_reason: "refusal",
              stop_details: {
                type: "refusal",
                category: "cyber",
                explanation: "Cannot share another user's private token.",
              },
            },
            usage: { output_tokens: 0 },
          },
          { type: "message_stop" },
        ])
      )
    );

    const events = [];
    for await (const event of streamChat(BASE_PARAMS)) {
      events.push(event);
    }

    expect(events).toContainEqual({
      type: "error",
      message:
        "Anthropic refused the request: Cannot share another user's private token.",
    });
    expect(events.some((e) => e.type === "done")).toBe(false);
  });

  it("emits an error event when streamChat hits max_tokens without output", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          {
            type: "message_delta",
            delta: { stop_reason: "max_tokens" },
            usage: { output_tokens: 0 },
          },
          { type: "message_stop" },
        ])
      )
    );

    const events = [];
    for await (const event of streamChat(BASE_PARAMS)) {
      events.push(event);
    }

    expect(events).toContainEqual({
      type: "error",
      message:
        'Anthropic stopped with reason "max_tokens" before producing any output.',
    });
  });

  it("preserves partial text when streamChat hits max_tokens after emitting text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          {
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          },
          {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "Partial reply" },
          },
          {
            type: "message_delta",
            delta: { stop_reason: "max_tokens" },
            usage: { output_tokens: 12 },
          },
          { type: "message_stop" },
        ])
      )
    );

    const events = [];
    for await (const event of streamChat(BASE_PARAMS)) {
      events.push(event);
    }

    expect(events.some((e) => e.type === "error")).toBe(false);
    expect(events).toContainEqual({
      type: "text-delta",
      delta: "Partial reply",
    });
    expect(events).toContainEqual({ type: "done" });
  });

  it("throws when chat() receives stop_reason refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            stop_reason: "refusal",
            stop_details: {
              type: "refusal",
              explanation: "Policy refusal.",
            },
            content: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(chat(BASE_PARAMS)).rejects.toThrow(
      "Anthropic refused the request: Policy refusal."
    );
  });

  it("throws when chat() hits max_tokens with empty content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            stop_reason: "max_tokens",
            content: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(chat(BASE_PARAMS)).rejects.toThrow(
      'Anthropic stopped with reason "max_tokens" before producing any output.'
    );
  });

  it("returns text normally when chat() ends with end_turn", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [{ type: "text", text: "Order 10022 is shipped." }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(chat(BASE_PARAMS)).resolves.toEqual({
      text: "Order 10022 is shipped.",
      toolCalls: [],
    });
  });
});
