// Validate URL format
export function isValidUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Addresses a browser can reach a local server through: both loopbacks (what
 * `localhost` resolves to) and both wildcards. A listener on any of them shares
 * the port with the Inspector, because operating systems let a bind to one of
 * these addresses succeed while another process holds a different one.
 */
const SHARED_PORT_HOSTS = ["127.0.0.1", "::1", "0.0.0.0", "::"];

/** Bind and release `port` on `host`; resolves to the error code on failure. */
async function probePort(
  port: number,
  host: string | undefined
): Promise<string | undefined> {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", (error: NodeJS.ErrnoException) =>
      resolve(error.code ?? "UNKNOWN")
    );
    server.listen(port, host, () => {
      server.close(() => resolve(undefined));
    });
  });
}

/**
 * Find the first port at or after `startPort` that {@link isPortAvailable}
 * accepts for `host`.
 */
export async function findAvailablePort(
  startPort = 8080,
  host?: string,
  maxAttempts = 100
): Promise<number> {
  for (let port = startPort; port < startPort + maxAttempts; port++) {
    if (await isPortAvailable(port, host)) return port;
  }
  throw new Error(
    `No available port found after trying ${maxAttempts} ports starting from ${startPort}`
  );
}

/**
 * Determines whether a TCP port is free for the Inspector to listen on.
 *
 * The port must bind on `host`, and no other process may be listening on it on
 * any loopback or wildcard address: otherwise `localhost:<port>` could reach
 * that process instead of the Inspector.
 *
 * @param port - The port number to check (1–65535)
 * @param host - The address the Inspector will listen on (Node's default when omitted)
 * @returns `true` if the port is free, `false` otherwise
 */
export async function isPortAvailable(
  port: number,
  host?: string
): Promise<boolean> {
  if ((await probePort(port, host)) !== undefined) return false;
  for (const sharedHost of SHARED_PORT_HOSTS) {
    // Any other failure means this machine lacks the address family, so
    // nothing can be listening there.
    if ((await probePort(port, sharedHost)) === "EADDRINUSE") return false;
  }
  return true;
}

/**
 * Parses a TCP port number from command-line arguments using the `--port` flag.
 *
 * If `--port` is present and followed by an integer between 1 and 65535, returns that port.
 *
 * @returns The parsed port number if valid, `null` if the flag is missing or the value is invalid.
 */
export function parsePortFromArgs(): number | null {
  const portArgIndex = process.argv.indexOf("--port");
  if (portArgIndex !== -1 && portArgIndex + 1 < process.argv.length) {
    const portValue = Number.parseInt(process.argv[portArgIndex + 1], 10);
    if (!Number.isNaN(portValue) && portValue >= 1 && portValue <= 65535) {
      return portValue;
    }
  }
  return null;
}

/**
 * Checks if the `--no-open` flag is present in command-line arguments.
 *
 * @returns `true` if `--no-open` is present, `false` otherwise.
 */
export function hasNoOpenFlag(): boolean {
  return process.argv.includes("--no-open");
}

/**
 * Return startup diagnostics that are useful without reflecting error messages,
 * stacks, URLs, headers, or other potentially sensitive values into logs.
 */
export function formatErrorDiagnostic(error: unknown): string {
  if (!(error instanceof Error)) {
    return `UnknownError (${typeof error})`;
  }

  const safeName = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(error.name)
    ? error.name
    : "Error";
  const candidateCode = (error as NodeJS.ErrnoException).code;
  const safeCode =
    typeof candidateCode === "string" &&
    /^[A-Z][A-Z0-9_]{0,31}$/.test(candidateCode)
      ? candidateCode
      : undefined;

  return safeCode ? `${safeName} (${safeCode})` : safeName;
}

/**
 * Helper function to format error responses with context and timestamp
 */
export function formatErrorResponse(error: unknown, context: string) {
  const timestamp = new Date().toISOString();
  const errorMessage = error instanceof Error ? error.message : "Unknown error";
  const errorStack = error instanceof Error ? error.stack : undefined;

  // Log detailed error server-side for debugging
  console.error(`[${timestamp}] Error in ${context}:`, {
    message: errorMessage,
    stack: errorStack,
  });

  return {
    error: errorMessage,
    context,
    timestamp,
    // Only include stack in development mode
    ...(process.env.NODE_ENV === "development" && errorStack
      ? { stack: errorStack }
      : {}),
  };
}
