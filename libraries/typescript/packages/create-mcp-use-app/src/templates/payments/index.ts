import { createLanePayments, FixedPrice } from "@getonlane/mcp-payments";
import { MCPServer } from "mcp-use";
import { oauthBetterAuthProvider } from "mcp-use/oauth/better-auth";
import { z } from "zod";

import { auth, consentPage, origin, signInPage } from "./auth.js";
import { env } from "./env.js";

const server = new MCPServer({
  name: "{{PROJECT_NAME}}",
  title: "{{PROJECT_NAME}}",
  version: "1.0.0",
  description: "An MCP server that charges for tool calls with Lane",
  // Lane bills a signed-in user, so tools need sign-in.
  oauth: oauthBetterAuthProvider({ authURL: `${origin}/api/auth` }),
  publicLandingPage: true,
});

// Better Auth's routes and pages, served by this server.
server.all("/api/auth/*", (c) => auth.handler(c.req.raw));
server.get("/.well-known/oauth-authorization-server/api/auth", (c) =>
  auth.handler(c.req.raw)
);
server.get("/sign-in", (c) => c.html(signInPage));
server.get("/consent", (c) => c.html(consentPage));

const lane = createLanePayments({
  auth: { type: "bearer_api_key", apiKey: env("LANE_API_KEY") },
  resource: new URL("/mcp", origin),
  // Tells Lane who is calling: the signed-in user and the MCP client.
  resolveCaller: (ctx: {
    auth?: { user: { id: string }; clientId?: string };
  }) =>
    ctx.auth?.clientId
      ? { sub: ctx.auth.user.id, clientId: ctx.auth.clientId }
      : null,
});

const reportInput = z.object({
  ticker: z.string().describe("Stock ticker, such as AAPL"),
});

// A paid tool. The first call answers payment_required with a checkout link.
// The user approves in their Lane wallet, the agent calls the tool again,
// and only then does the handler run and Lane bill $5.
server.tool(
  {
    name: "generate_report",
    description: "Write a short report on a stock. Costs $5 per report.",
    schema: reportInput,
  },
  lane.paidTool(
    {
      name: "generate_report",
      inputSchema: z.toJSONSchema(reportInput),
      product: "report-summary",
      price: new FixedPrice({ amount_cents: 500 }),
    },
    async ({ ticker }: z.infer<typeof reportInput>) => ({
      content: [{ type: "text", text: `Report on ${ticker}: ...` }],
    })
  )
);

export default server;
