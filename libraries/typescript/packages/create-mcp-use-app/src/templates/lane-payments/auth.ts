import { oauthProvider } from "@better-auth/oauth-provider";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { anonymous, jwt } from "better-auth/plugins";

import { env } from "./env.js";

// The public origin of this server. Manufact Cloud sets MCP_URL for you.
export const origin = process.env.MCP_URL ?? "http://localhost:3000";

// Better Auth signs users in and gives MCP clients their access tokens.
// It runs inside this server, at /api/auth.
export const auth = betterAuth({
  baseURL: origin,
  basePath: "/api/auth",
  secret: env("BETTER_AUTH_SECRET"),
  // No database: users live in memory and reset when the server restarts.
  // Add a database before you go live: https://better-auth.com/docs/concepts/database
  hooks: {
    // MCP clients such as Claude Code, Cursor and the mcp-use inspector sign in
    // through a localhost callback. Better Auth allows that only for "native"
    // clients, so register clients as native unless they say otherwise.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/oauth2/register") {
        return {
          context: { body: { application_type: "native", ...ctx.body } },
        };
      }
    }),
  },
  plugins: [
    // One-click sign-in, so you can try the template without an account.
    anonymous(),
    jwt(),
    oauthProvider({
      loginPage: "/sign-in",
      consentPage: "/consent",
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      // Tokens are only good for this server's MCP endpoint.
      resources: [`${origin}/mcp`],
      clientRegistrationDefaultResources: [`${origin}/mcp`],
    }),
  ],
});

/** Sends a form's choice to Better Auth and follows the redirect it returns. */
function page(title: string, button: string, endpoint: string, body: string) {
  return `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>${title}</title></head>
  <body style="font-family: system-ui; max-width: 24rem; margin: 4rem auto">
    <h1>${title}</h1>
    <button id="go">${button}</button>
    <script>
      document.querySelector("#go").onclick = async () => {
        const oauth_query = location.search.slice(1);
        const response = await fetch("${endpoint}", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(${body}),
        });
        const data = await response.json();
        if (data.url) location.href = data.url;
        else alert(data.message ?? "Something went wrong");
      };
    </script>
  </body>
</html>`;
}

export const signInPage = page(
  "Sign in",
  "Continue as guest",
  "/api/auth/sign-in/anonymous",
  "{ oauth_query }"
);

export const consentPage = page(
  "Allow this app to use the server?",
  "Allow",
  "/api/auth/oauth2/consent",
  "{ accept: true, oauth_query }"
);
