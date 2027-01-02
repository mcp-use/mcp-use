import { describe, expect, it, vi, afterEach } from "vitest";

import { chat, streamChat } from "../providers/anthropic.js";

const params = {
  config: { provider: "anthropic", model: "claude-test", apiKey: "test" },
  messages: [{ role: "user" as const, content: "hello" }],
};

describe("Anthropic stop reasons without text", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("chat throws on refusal instead of returning empty text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            content: [],
            stop_reason: "refusal",
            stop_details: { type: "refusal", explanation: "cannot help" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(chat(params as any)).rejects.toThrow(/refusal.*cannot help/);
  });

  it("streamChat yields an error on refusal instead of only done", async () => {
    const sse = [
      { type: "message_start", message: { usage: { input_tokens: 3 } } },
      {
        type: "message_delta",
        delta: {
          stop_reason: "refusal",
          stop_details: { type: "refusal", explanation: "cannot help" },
        },
        usage: { output_tokens: 0 },
      },
      { type: "message_stop" },
    ]
      .map((event) => `data: ${JSON.stringify(event)}\n\n`)
      .join("");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(sse, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        })
      )
    );

    const events = [];
    for await (const event of streamChat(params as any)) events.push(event);

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "error",
        message: expect.stringMatching(/refusal.*cannot help/),
      })
    );
  });

  it("chat throws on max_tokens with no text or tool call", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ content: [], stop_reason: "max_tokens" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(chat(params as any)).rejects.toThrow(/max_tokens/);
  });
});
