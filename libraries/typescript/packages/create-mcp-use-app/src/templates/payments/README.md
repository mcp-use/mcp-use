# Paid MCP Server built with mcp-use and Lane

This is an MCP server project bootstrapped with [`create-mcp-use-app`](https://mcp-use.com/docs/typescript/getting-started/quickstart). Its `generate_report` tool costs $5, paid through [Lane](https://getonlane.com) with [`@getonlane/mcp-payments`](https://www.npmjs.com/package/@getonlane/mcp-payments).

The first call answers `payment_required` with a link to Lane's checkout. The user approves the purchase in their Lane wallet, the agent calls the tool again, and the tool runs. The card stays with Lane: neither the agent nor this server sees it.

## Getting Started

1. Create a Lane account at [console.getonlane.com](https://console.getonlane.com) and copy your sandbox API key.
2. Copy `.env.example` to `.env` and fill it in.
3. Run the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000/mcp/inspector](http://localhost:3000/mcp/inspector), sign in as a guest, and call `generate_report`.

## How it works

| File       | What it does                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts` | The MCP server and its paid tool. `lane.paidTool` sets the price, and `resolveCaller` tells Lane which signed-in user is calling. |
| `auth.ts`  | Sign-in with [Better Auth](https://better-auth.com), served by this server at `/api/auth`, plus the sign-in and consent pages.     |
| `env.ts`   | Reads the settings in `.env`.                                                                                                     |

Lane bills a signed-in user, so tools need sign-in. The template signs users in as guests and keeps users in memory. Before you go live, add a [database](https://better-auth.com/docs/concepts/database) and a real sign-in method, such as [email and password](https://better-auth.com/docs/authentication/email-password).

## Deploy

```bash
npm run deploy
```

Set `LANE_API_KEY` and `BETTER_AUTH_SECRET` as environment variables on the deployed server. On Manufact Cloud, `MCP_URL` is set for you.

## Learn More

- [mcp-use Documentation](https://mcp-use.com/docs/typescript/getting-started/quickstart)
- [Lane documentation](https://docs.getonlane.com/sell/overview)
- [`@getonlane/mcp-payments` README](https://www.npmjs.com/package/@getonlane/mcp-payments): variable prices, carts, subscriptions and webhooks
