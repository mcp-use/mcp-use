/**
 * Tool names accepted by LLM providers. OpenAI and Anthropic require
 * `^[a-zA-Z0-9_-]{1,64}$`; MCP allows more (for example `.` and `/`, and any
 * Unicode in older servers), so an MCP tool name can't always be sent as is.
 */
const PROVIDER_TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;

/** Longest base name, leaving room for the `_N` suffix used to deduplicate. */
const MAX_BASE_LENGTH = 60;

/**
 * Returns a provider-safe tool name for an MCP tool name.
 *
 * Names that are already valid are returned unchanged. Otherwise runs of
 * invalid characters become `_`, the result is trimmed to fit, and a name that
 * doesn't start with a letter or underscore (as Gemini requires) gets a
 * `tool_` prefix. A name with no usable characters becomes `fallback`.
 *
 * @param name - The MCP tool name.
 * @param fallback - Name to use when nothing usable remains.
 * @returns A name that matches `^[a-zA-Z0-9_-]{1,64}$`.
 */
export function providerToolName(name: string, fallback = "tool"): string {
  if (PROVIDER_TOOL_NAME.test(name)) return name;

  let safe = name
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "");
  if (!safe) return fallback;
  if (!/^[A-Za-z_]/.test(safe)) safe = `tool_${safe}`;
  return safe.slice(0, MAX_BASE_LENGTH);
}
