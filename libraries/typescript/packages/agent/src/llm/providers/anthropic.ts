import { extractSystem, parseDataUrl } from "../messageFormat.js";
import { parseSSE } from "../sse.js";
import type {
  ContentPart,
  LlmStreamEvent,
  ProviderConfig,
  ProviderMessage,
  ProviderTool,
  TokenUsage,
} from "../types.js";
import { mergeTokenUsage, tokenUsageFromRecord } from "../usage.js";

interface ChatParams {
  config: ProviderConfig;
  messages: ProviderMessage[];
  tools?: ProviderTool[];
  signal?: AbortSignal;
}

const DEFAULT_ENDPOINT = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_MAX_TOKENS = 4096;

function formatStopDetails(stopDetails: unknown): string {
  if (!stopDetails || typeof stopDetails !== "object") return "";
  const details = stopDetails as Record<string, unknown>;
  if (typeof details.explanation === "string" && details.explanation.trim()) {
    return details.explanation.trim();
  }
  if (typeof details.category === "string" && details.category.trim()) {
    return `category: ${details.category.trim()}`;
  }
  return "";
}

function formatUnexpectedStopError(
  stopReason: unknown,
  stopDetails: unknown,
  hasContent: boolean
): string | null {
  if (stopReason === "refusal") {
    const detail = formatStopDetails(stopDetails);
    return detail
      ? `Anthropic refused the request: ${detail}`
      : "Anthropic refused the request.";
  }
  if (stopReason === "max_tokens" && !hasContent) {
    return 'Anthropic stopped with reason "max_tokens" before producing any output.';
  }
  return null;
}

function buildImageBlock(p: ContentPart) {
  if (p.type !== "image") return null;
  if (p.data && p.mimeType) {
    return {
      type: "image",
      source: { type: "base64", media_type: p.mimeType, data: p.data },
    };
  }
  const parsed = parseDataUrl(p.url);
  if (parsed) {
    return {
      type: "image",
      source: {
        type: "base64",
        media_type: parsed.mimeType,
        data: parsed.data,
      },
    };
  }
  // Assume it's a remote URL; Anthropic supports url sources too.
  return { type: "image", source: { type: "url", url: p.url } };
}

function toAnthropicContent(content: string | ContentPart[]): unknown {
  if (typeof content === "string") {
    return [{ type: "text", text: content || "[no content]" }];
  }
  const blocks: unknown[] = [];
  for (const p of content) {
    if (p.type === "text") {
      if (p.text) blocks.push({ type: "text", text: p.text });
    } else {
      const img = buildImageBlock(p);
      if (img) blocks.push(img);
    }
  }
  if (blocks.length === 0) blocks.push({ type: "text", text: "[no content]" });
  return blocks;
}

function toAnthropicToolResultContent(
  content: string | ContentPart[]
): unknown {
  if (typeof content === "string") {
    return content || "[no content]";
  }
  const blocks: unknown[] = [];
  for (const p of content) {
    if (p.type === "text") {
      if (p.text) blocks.push({ type: "text", text: p.text });
    } else if (p.type === "image") {
      const img = buildImageBlock(p);
      if (img) blocks.push(img);
    }
  }
  if (blocks.length === 0) {
    return "[no content]";
  }
  return blocks;
}

export function toAnthropicMessages(messages: ProviderMessage[]): unknown[] {
  const out: any[] = [];
  for (const m of messages) {
    if (m.role === "tool") {
      // Anthropic packs tool results into a user message.
      const last = out[out.length - 1];
      const block = {
        type: "tool_result",
        tool_use_id: m.toolCallId,
        content: toAnthropicToolResultContent(m.content),
        ...(m.toolIsError ? { is_error: true } : {}),
      };
      if (last && last.role === "user" && Array.isArray(last.content)) {
        last.content.push(block);
      } else {
        out.push({ role: "user", content: [block] });
      }
      continue;
    }
    if (m.role === "assistant") {
      const blocks: any[] = [];
      const textContent =
        typeof m.content === "string"
          ? m.content
          : Array.isArray(m.content)
            ? m.content.map((p) => (p.type === "text" ? p.text : "")).join("")
            : "";
      if (textContent) blocks.push({ type: "text", text: textContent });
      if (m.toolCalls?.length) {
        for (const tc of m.toolCalls) {
          blocks.push({
            type: "tool_use",
            id: tc.id,
            name: tc.name,
            input: tc.args ?? {},
          });
        }
      }
      if (blocks.length === 0) {
        blocks.push({ type: "text", text: "[no content]" });
      }
      out.push({ role: "assistant", content: blocks });
      continue;
    }
    out.push({ role: "user", content: toAnthropicContent(m.content) });
  }
  return out;
}

function buildBody(params: ChatParams, stream: boolean) {
  const { config, messages, tools } = params;
  const { system, rest } = extractSystem(messages);
  const body: Record<string, unknown> = {
    model: config.model,
    max_tokens: config.maxTokens ?? DEFAULT_MAX_TOKENS,
    messages: toAnthropicMessages(rest),
    ...(stream ? { stream: true } : {}),
  };
  if (config.temperature !== undefined) body.temperature = config.temperature;
  if (system) body.system = system;
  if (tools && tools.length > 0) {
    body.tools = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema,
      // Anthropic buffers each parameter value by default. That makes a tool
      // with one large string argument (code, SVG, a document, etc.) appear to
      // have no input until the whole value has finished generating. Request
      // eager input only for streaming calls so input_json_delta events arrive
      // while the model is still writing the value.
      ...(stream ? { eager_input_streaming: true } : {}),
    }));
  }
  return body;
}

export async function* streamChat(
  params: ChatParams
): AsyncGenerator<LlmStreamEvent, void, unknown> {
  const { config, signal } = params;
  const res = await fetch(DEFAULT_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify(buildBody(params, true)),
    signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Anthropic request failed (${res.status} ${res.statusText}): ${text}`
    );
  }

  // Content block state by index.
  const blocks = new Map<
    number,
    {
      kind: "text" | "tool_use";
      id?: string;
      name?: string;
      argsJson: string;
      emittedStart: boolean;
    }
  >();
  let usage: TokenUsage | undefined;
  let stopReason: string | undefined;
  let stopDetails: unknown;
  let hasContent = false;
  let emittedStopError = false;

  for await (const ev of parseSSE(res.body, signal)) {
    let parsed: any;
    try {
      parsed = JSON.parse(ev.data);
    } catch {
      continue;
    }
    const t = parsed?.type;
    if (t === "message_start") {
      usage = tokenUsageFromRecord(parsed?.message?.usage);
    } else if (t === "message_delta") {
      if (typeof parsed?.delta?.stop_reason === "string") {
        stopReason = parsed.delta.stop_reason;
      }
      if (parsed?.delta?.stop_details !== undefined) {
        stopDetails = parsed.delta.stop_details;
      }
      const deltaUsage = tokenUsageFromRecord(parsed?.usage);
      if (deltaUsage) {
        // `message_delta` carries `output_tokens` only. A spread merge replaced the input
        // and cache counters captured at `message_start` with `undefined`, because
        // `tokenUsageFromRecord` returns every key and sets absent ones to `undefined`.
        usage = mergeTokenUsage(usage, deltaUsage);
        // The total is deliberately not recomputed here. `message_stop` owns it, so there
        // is one place that knows how Anthropic bills rather than two that can drift.
      }
    } else if (t === "content_block_start") {
      const idx = parsed.index as number;
      const cb = parsed.content_block ?? {};
      if (cb.type === "tool_use") {
        hasContent = true;
        blocks.set(idx, {
          kind: "tool_use",
          id: cb.id,
          name: cb.name,
          argsJson: "",
          emittedStart: false,
        });
        yield {
          type: "tool-call-start",
          index: idx,
          toolCallId: cb.id,
          toolName: cb.name,
        };
        const entry = blocks.get(idx);
        if (entry) entry.emittedStart = true;
      } else {
        blocks.set(idx, {
          kind: "text",
          argsJson: "",
          emittedStart: false,
        });
      }
    } else if (t === "content_block_delta") {
      const idx = parsed.index as number;
      const d = parsed.delta ?? {};
      const entry = blocks.get(idx);
      if (!entry) continue;
      if (d.type === "text_delta" && typeof d.text === "string") {
        if (d.text.length > 0) hasContent = true;
        yield { type: "text-delta", delta: d.text };
      } else if (
        d.type === "input_json_delta" &&
        typeof d.partial_json === "string" &&
        entry.kind === "tool_use"
      ) {
        entry.argsJson += d.partial_json;
        yield {
          type: "tool-call-args-delta",
          index: idx,
          toolCallId: entry.id!,
          toolName: entry.name!,
          argsDelta: d.partial_json,
        };
      }
    } else if (t === "content_block_stop") {
      const idx = parsed.index as number;
      const entry = blocks.get(idx);
      if (entry && entry.kind === "tool_use" && entry.id && entry.name) {
        let args: Record<string, unknown> = {};
        if (entry.argsJson) {
          try {
            args = JSON.parse(entry.argsJson);
          } catch {
            yield {
              type: "error",
              message: `Anthropic returned invalid JSON arguments for tool "${entry.name}".`,
            };
            return;
          }
        }
        yield {
          type: "tool-call-ready",
          index: idx,
          toolCallId: entry.id,
          toolName: entry.name,
          args,
        };
      }
    } else if (t === "message_stop") {
      if (usage) {
        // Anthropic reports the cache counters alongside `input_tokens` and bills all of
        // them, so input + output understates the call. `message_delta` revises
        // `output_tokens` after `message_start` set a total, so the earlier total is stale
        // by this point and is recomputed rather than trusted.
        const billed =
          (usage.inputTokens ?? 0) +
          (usage.cachedInputTokens ?? 0) +
          (usage.cacheCreationInputTokens ?? 0) +
          (usage.outputTokens ?? 0);
        const totalTokens =
          usage.inputTokens === undefined && usage.outputTokens === undefined
            ? usage.totalTokens
            : billed;
        yield { type: "usage", usage: { ...usage, totalTokens } };
      }
      const stopError = formatUnexpectedStopError(
        stopReason,
        stopDetails,
        hasContent
      );
      if (stopError) {
        emittedStopError = true;
        yield { type: "error", message: stopError };
        return;
      }
    } else if (t === "error") {
      yield {
        type: "error",
        message: parsed?.error?.message ?? "Anthropic stream error",
      };
    }
  }
  if (!emittedStopError) {
    const stopError = formatUnexpectedStopError(
      stopReason,
      stopDetails,
      hasContent
    );
    if (stopError) {
      yield { type: "error", message: stopError };
      return;
    }
  }
  yield { type: "done" };
}

export async function chat(params: ChatParams): Promise<{
  text: string;
  toolCalls: { id: string; name: string; args: Record<string, unknown> }[];
}> {
  const { config, signal } = params;
  const res = await fetch(DEFAULT_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify(buildBody(params, false)),
    signal,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Anthropic request failed (${res.status} ${res.statusText}): ${text}`
    );
  }
  const json = await res.json();
  let text = "";
  const toolCalls: {
    id: string;
    name: string;
    args: Record<string, unknown>;
  }[] = [];
  for (const block of json?.content ?? []) {
    if (block.type === "text" && typeof block.text === "string") {
      text += block.text;
    } else if (block.type === "tool_use") {
      toolCalls.push({
        id: block.id,
        name: block.name,
        args:
          block.input && typeof block.input === "object"
            ? (block.input as Record<string, unknown>)
            : {},
      });
    }
  }
  const stopError = formatUnexpectedStopError(
    json?.stop_reason,
    json?.stop_details,
    text.length > 0 || toolCalls.length > 0
  );
  if (stopError) {
    throw new Error(stopError);
  }
  return { text, toolCalls };
}
