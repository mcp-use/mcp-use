/** Cloud API base URL. */
export function cloudApiUrl(): string {
  const configured =
    process.env["MCP_USE_CLOUD_API_URL"] ?? process.env["MCP_API_URL"];
  const base = configured ?? "https://cloud.manufact.com/api/v1";
  return base.replace(/\/+$/, "").replace(/\/api\/v1$/, "") + "/api/v1";
}

/** Cloud web application URL. */
export function cloudWebUrl(): string {
  return (
    process.env["MCP_USE_CLOUD_WEB_URL"] ?? "https://manufact.com"
  ).replace(/\/+$/, "");
}

/** OAuth base URL hosting device authorization endpoints. */
export function cloudAuthUrl(): string {
  return cloudApiUrl().replace(/\/api\/v1$/, "");
}
