/** Number of leading hex characters of the digest used as a subdomain label. */
const ENDPOINT_HASH_LENGTH = 32;

/**
 * Hash a public MCP endpoint the way hosts derive sandbox subdomains from it:
 * the first 32 hex characters of the SHA-256 digest of the endpoint string,
 * taken verbatim (scheme, host, port, path, trailing slash and query).
 *
 * @internal
 */
export async function hashMcpEndpoint(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(endpoint)
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return hex.slice(0, ENDPOINT_HASH_LENGTH);
}
