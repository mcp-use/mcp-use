/** MCP Events protocol registration and HTTP compatibility. @internal */

import { JSONObjectSchema } from "@modelcontextprotocol/core";
import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  INVALID_PARAMS,
  INTERNAL_ERROR,
  ProtocolError,
  isJSONRPCRequest,
  isLegacyRequest,
  type JSONObject,
  type ServerCapabilities,
  type ServerEventBus,
  type ServerExtension,
} from "@modelcontextprotocol/server";

import type { MountMcpOptions } from "../mount-mcp.js";
import { EventsError } from "./define.js";
import type { Dialect, EventsRuntime } from "./runtime.js";

const EVENTS_EXTENSION_ID = "io.modelcontextprotocol/events";
const OPERATIONS = ["list", "subscribe", "unsubscribe", "poll"] as const;
type GetRuntime = () => Promise<EventsRuntime>;

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Read client identity and capabilities from the request envelope after dispatch. */
function dialectOf(
  params: Record<string, unknown>,
  headers: Headers | undefined,
  envelope: unknown
): Dialect {
  const meta = record(envelope);
  const name = record(meta?.[CLIENT_INFO_META_KEY])?.name;
  if (typeof name === "string" && /^openai-mcp/i.test(name.trim()))
    return "chatgpt";
  const url = record(params.delivery)?.url;
  if (typeof url === "string" && URL.canParse(url)) {
    const host = new URL(url).hostname;
    if (host === "openai.com" || host.endsWith(".openai.com")) return "chatgpt";
  }
  const caps = record(meta?.[CLIENT_CAPABILITIES_META_KEY]);
  return record(caps?.extensions)?.[EVENTS_EXTENSION_ID] !== undefined ||
    headers?.has("mcp-name")
    ? "sep"
    : "chatgpt";
}

function protocolError(error: unknown): ProtocolError {
  if (error instanceof ProtocolError) return error;
  if (error instanceof EventsError)
    return new ProtocolError(
      error.code === "forbidden" ? -32024 : INVALID_PARAMS,
      error.message,
      error.data
    );
  return new ProtocolError(
    INTERNAL_ERROR,
    error instanceof Error ? error.message : String(error)
  );
}

/**
 * Install one set of request handlers per request-scoped server. The runtime, including
 * subscriptions, polling cursors and the delivery queue, outlives the server.
 */
export function eventsExtension(getRuntime: GetRuntime): ServerExtension {
  return {
    id: EVENTS_EXTENSION_ID,
    setup(ctx) {
      ctx.capability({ listChanged: true });
      // ChatGPT looks for this additional top-level capability.
      const chatgpt: ServerCapabilities & { events: JSONObject } = {
        events: {},
      };
      ctx.mcp.server.registerCapabilities(chatgpt);
      for (const operation of OPERATIONS) {
        ctx.setRequestHandler(
          `events/${operation}`,
          { params: JSONObjectSchema },
          async (params, { http, mcpReq }) => {
            const runtime = await getRuntime();
            const dialect = dialectOf(
              params,
              http?.req?.headers,
              mcpReq.envelope
            );
            try {
              return await runtime[operation](dialect, params, http?.authInfo);
            } catch (error) {
              throw protocolError(error);
            }
          }
        );
      }
    },
  };
}

/**
 * Handle list-change streams, routing errors that require HTTP 400 and
 * single JSON replies for ChatGPT clients that use initialize. These
 * responses need transport controls unavailable in method handlers.
 */
export function eventsPreflight(
  getRuntime: GetRuntime,
  bus: ServerEventBus | undefined,
  legacy: "stateless" | "reject" | undefined
): NonNullable<MountMcpOptions["preflight"]> {
  return async (request, body, authInfo) => {
    const candidate = record(body)?.method;
    if (
      typeof candidate !== "string" ||
      !(
        candidate.startsWith("events/") || candidate === "subscriptions/listen"
      ) ||
      !isJSONRPCRequest(body)
    )
      return;
    const { id, method, params = {} } = body;
    if (method === "subscriptions/listen") {
      if (
        record(params.notifications)?.eventsListChanged !== true ||
        (await isLegacyRequest(request, body))
      )
        return;
      return (await getRuntime()).listen(body, request.signal, bus);
    }
    const operation = OPERATIONS.find((name) => method === `events/${name}`);
    if (operation === undefined) return;
    // ChatGPT also supports webhooks over initialize. SEP-3415 starts at 2026-07-28.
    const isLegacy = await isLegacyRequest(request, body);
    if (isLegacy && legacy === "reject") return;
    if (!isLegacy && operation === "list") return;
    const runtime = await getRuntime();
    try {
      if (operation !== "list")
        await runtime.checkHeaders(
          params,
          request.headers,
          isLegacy
            ? "chatgpt"
            : dialectOf(params, request.headers, params._meta)
        );
      if (!isLegacy) return;
      const result = await runtime[operation]("chatgpt", params, authInfo);
      return Response.json({ jsonrpc: "2.0", id, result });
    } catch (error) {
      const { code, message, data } = protocolError(error);
      return Response.json(
        { jsonrpc: "2.0", id, error: { code, message, data } },
        { status: code === -32020 ? 400 : 200 }
      );
    }
  };
}
