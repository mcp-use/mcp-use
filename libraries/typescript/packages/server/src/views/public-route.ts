const PUBLIC_CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css",
  ".gif": "image/gif",
  ".html": "text/html",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript",
  ".json": "application/json",
  ".map": "application/json",
  ".mjs": "application/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** Resolve the media type of a generated or public asset. @internal */
export function publicContentType(filename: string): string {
  const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  return PUBLIC_CONTENT_TYPES[extension] ?? "application/octet-stream";
}

/**
 * Resolve a request subpath to an on-disk file under `publicRoot`, rejecting
 * path traversal.
 *
 * @param publicRoot - Absolute path to the `public/` directory on disk.
 * @param subpath - Request path after the `/public/` route prefix.
 * @returns Absolute file path when safe and present, otherwise `null`.
 *
 * @internal
 */
export async function resolvePublicFilePath(
  publicRoot: string,
  subpath: string
): Promise<string | null> {
  const { stat } = await import("node:fs/promises");
  const { resolve, sep } = await import("node:path");

  if (
    subpath === "" ||
    subpath.includes("\\") ||
    subpath.split("/").some((segment) => segment === "..")
  ) {
    return null;
  }
  const clean = subpath.replace(/^\/+/, "");
  if (clean === "" || clean.endsWith("/")) {
    return null;
  }
  const root = resolve(publicRoot);
  const abs = resolve(root, clean);
  if (abs !== root && !abs.startsWith(root + sep)) {
    return null;
  }
  try {
    if (!(await stat(abs)).isFile()) {
      return null;
    }
  } catch {
    return null;
  }
  return abs;
}

/**
 * Serve one static view-bundle or project-public file.
 *
 * @param diskPath - Absolute path resolved by {@link resolvePublicFilePath}.
 * @param options - `head` returns headers without opening a file stream.
 *   When `deferCors` is true, omit hardcoded `ACAO: *` so global
 *   {@link ServerConfig.cors} middleware owns CORS headers.
 * @returns A `Response` with `Cache-Control: public, max-age=0, must-revalidate`
 * and optionally `Access-Control-Allow-Origin: *` so cross-origin sandboxed
 * view iframes can load static files (module scripts and fetches use CORS mode).
 *
 * @internal
 */
export async function servePublicFile(
  diskPath: string,
  options: { deferCors?: boolean; head?: boolean } = {}
): Promise<Response> {
  const { readFile } = await import("node:fs/promises");
  const contentType = publicContentType(diskPath);
  const body =
    options.head === true ? null : new Uint8Array(await readFile(diskPath));
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=0, must-revalidate",
      ...(options.deferCors !== true && {
        "Access-Control-Allow-Origin": "*",
      }),
    },
  });
}
