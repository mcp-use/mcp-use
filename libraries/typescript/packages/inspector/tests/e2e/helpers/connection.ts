import { expect, type Locator, type Page } from "@playwright/test";

import { getTestMatrix } from "./test-matrix";

/** Inspector tab ids (see src/client/components/layout/layoutTabs.ts). */
export type InspectorTabId =
  | "server-metadata"
  | "chat"
  | "tools"
  | "prompts"
  | "resources"
  | "skills"
  | "sampling"
  | "elicitation"
  | "notifications"
  | "events"
  | "connection-settings";

/**
 * The visible tab control for a tab id.
 *
 * On desktop the tabs are plain buttons in the left sidebar; the header tab
 * bar with role="tab" only renders below the lg breakpoint. Both carry
 * data-testid="tab-<id>", so select by test id and keep only the visible one.
 */
export function tabLocator(page: Page, id: InspectorTabId): Locator {
  return page.locator(`[data-testid="tab-${id}"]:visible`);
}

/** Click a tab and wait for its content heading. */
export async function openTab(
  page: Page,
  id: InspectorTabId,
  heading?: string | RegExp
): Promise<void> {
  await tabLocator(page, id).click();
  if (heading) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
}

/**
 * The pending-count badge next to a sidebar tab (SidebarNavCountBadge). It is
 * rendered in the <li> beside the tab button, not inside it.
 */
export function tabCountBadge(page: Page, id: InspectorTabId): Locator {
  return page.locator("li", { has: tabLocator(page, id) }).getByText(/^\d+$/);
}

/** Turn the sidebar RPC panel on if it is not already open. */
export async function openRpcPanel(page: Page): Promise<void> {
  const toggle = page.getByRole("switch", { name: "RPC Panel" }).first();
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-checked")) !== "true") {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute("aria-checked", "true");
}

/**
 * Number of JSON-RPC messages represented by the given RPC panel rows.
 *
 * The panel coalesces consecutive notifications with the same method into one
 * row labelled "×N", so counting rows undercounts. Sum the repeat suffixes.
 */
export async function countRpcMessages(rows: Locator): Promise<number> {
  const texts = await rows.allTextContents();
  return texts.reduce((total, text) => {
    const match = text.match(/×(\d+)/);
    return total + (match ? Number(match[1]) : 1);
  }, 0);
}

const JSON_RPC_META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": {
    name: "inspector-e2e",
    version: "1.0.0",
  },
  // Stateless modern requests must carry the client capabilities; the server
  // answers 400 without them.
  "io.modelcontextprotocol/clientCapabilities": {
    extensions: {
      "io.modelcontextprotocol/ui": {
        mimeTypes: ["text/html;profile=mcp-app"],
      },
    },
  },
};

/**
 * Issue a raw JSON-RPC request to the server under test from the Node side.
 *
 * Uses Playwright's request context rather than page.evaluate(fetch) so the
 * call is not subject to the browser's CORS preflight, which the v2 server
 * does not answer by default.
 */
export async function mcpJsonRpc<T>(
  page: Page,
  method: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const { serverUrl } = getTestMatrix();
  const response = await page.request.post(serverUrl, {
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-method": method,
      "mcp-protocol-version": "2026-07-28",
    },
    data: {
      jsonrpc: "2.0",
      id: Date.now(),
      method,
      params: { ...params, _meta: JSON_RPC_META },
    },
  });
  expect(response.ok(), `${method} returned HTTP ${response.status()}`).toBe(
    true
  );
  const body = (await response.json()) as { result: T };
  return body.result;
}

// CI environments (Docker/xvfb) need longer timeouts due to slower rendering
const CI_MULTIPLIER = process.env.CI ? 3 : 1;

/**
 * Wait for HMR reload to propagate. Use after modifying server or view files.
 * Gives the dev server time to rebuild and the Inspector time to reflect changes.
 */
export async function waitForHMRReload(
  page: Page,
  options?: { minMs?: number }
): Promise<void> {
  const minMs = options?.minMs ?? 2500;
  await page.waitForTimeout(minMs);
}

/**
 * Connect to the conformance test server
 * This helper can be used in beforeEach or beforeAll hooks
 */
export async function connectToConformanceServer(page: Page) {
  const { serverUrl } = getTestMatrix();
  const serverName = process.env.TEST_SERVER_NAME || "ConformanceTestServer";

  await expect(
    page.getByRole("heading", { name: "Connect", exact: true })
  ).toBeVisible();
  await page.getByTestId("connection-form-url-input").fill(serverUrl);
  await page.getByTestId("connection-form-connect-button").click();

  await expect(page.getByRole("heading", { name: serverName })).toBeVisible();
  await expect(page.getByTestId("server-tile-status-ready")).toBeVisible();
}

/**
 * Wait for the conformance tools used by view tests to be visible.
 *
 * @param page - Playwright page object
 * @param options - Optional configuration
 * @param options.skipIfMissing - If true, silently skip if the tools are not found
 */
export async function waitForViewTools(
  page: Page,
  options?: { skipIfMissing?: boolean }
) {
  const skipIfMissing = options?.skipIfMissing ?? false;

  if (skipIfMissing) {
    // HMR tests can start from a temporarily incomplete server definition.
    try {
      await expect(
        page.getByTestId("tool-item-get-weather-delayed")
      ).toBeVisible({
        timeout: 2000 * CI_MULTIPLIER,
      });
      await expect(
        page.getByTestId("tool-item-apps-sdk-only-card")
      ).toBeVisible({
        timeout: 2000 * CI_MULTIPLIER,
      });
    } catch {
      // Tools not present, continue anyway.
    }
  } else {
    await expect(page.getByTestId("tool-item-get-weather-delayed")).toBeVisible(
      {
        timeout: 10000 * CI_MULTIPLIER,
      }
    );
    await expect(page.getByTestId("tool-item-apps-sdk-only-card")).toBeVisible({
      timeout: 10000 * CI_MULTIPLIER,
    });
  }
}

/**
 * Navigate to the Tools tab for the connected server
 */
export async function navigateToTools(page: Page) {
  const { serverUrl } = getTestMatrix();
  await page.getByTestId(`server-tile-${serverUrl}`).click();
  await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible();
  await expect(page.getByTestId("tool-item-test_simple_text")).toBeVisible();

  await waitForViewTools(page);
}

/**
 * Navigate to inspector with autoConnect and ensure the Tools tab is open.
 * Works across all test matrix configurations by using getTestMatrix() for URLs.
 *
 * @param page - Playwright page object
 * @param options - Optional configuration
 * @param options.waitForViews - Whether to wait for view-related tools (default: false for HMR tests)
 */
export async function goToInspectorWithAutoConnectAndOpenTools(
  page: Page,
  options?: { waitForViews?: boolean }
) {
  const { inspectorUrl, serverUrl, usesBuiltinInspector } = getTestMatrix();
  const waitForViews = options?.waitForViews ?? false;
  const url = `${inspectorUrl}?autoConnect=${encodeURIComponent(serverUrl)}`;
  await page.goto(usesBuiltinInspector ? inspectorUrl : url);
  await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible();
  await expect(page.getByTestId("tool-item-test_simple_text")).toBeVisible();

  if (waitForViews) {
    await waitForViewTools(page);
  }
}

/**
 * Simulate the hosted inspector (e.g. inspector.manufact.com) by injecting the
 * runtime `window.__MANUFACT_CHAT_URL__` the server normally bakes in. This
 * flips the Chat tab to route through the managed cloud backend at `chatApiUrl`.
 *
 * Must be called before navigating to the inspector. Returns a list that
 * records every request made to the cloud chat endpoint, so tests can assert
 * whether (or not) chat was routed there.
 */
export async function enableHostedChatMode(
  page: Page,
  cloudChatUrl: string,
  opts?: { mockLlmProxy?: boolean | "login-required" | "success" }
): Promise<{
  calls: string[];
  llmCalls: string[];
  llmAuthorizations: string[];
}> {
  await page.addInitScript((url) => {
    (
      window as unknown as { __MANUFACT_CHAT_URL__?: string }
    ).__MANUFACT_CHAT_URL__ = url;
  }, cloudChatUrl);

  // Record + short-circuit any call to the cloud endpoint so the test never
  // depends on a real backend and a regression surfaces immediately.
  const calls: string[] = [];
  const llmCalls: string[] = [];
  const llmAuthorizations: string[] = [];
  await page.route(`${cloudChatUrl}**`, async (route) => {
    calls.push(route.request().url());
    await route.fulfill({ status: 502, body: "Bad Gateway" });
  });

  if (opts?.mockLlmProxy) {
    const llmBase = cloudChatUrl.replace(/\/chat\/stream\/?$/, "/llm");
    await page.route(`${llmBase}/**`, async (route) => {
      llmCalls.push(route.request().url());
      llmAuthorizations.push(
        (await route.request().allHeaders()).authorization ?? ""
      );
      if (opts.mockLlmProxy === "login-required") {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({
            error: "rate_limited",
            loginRequired: true,
            loginUrl: "https://manufact.com/login",
          }),
        });
        return;
      }
      const sse = [
        'data: {"choices":[{"delta":{"content":"4"}}]}\n\n',
        'data: {"choices":[{"finish_reason":"stop"}]}\n\n',
        "data: [DONE]\n\n",
      ].join("");
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: sse,
      });
    });
  }

  // Hosted identity discovers the cloud OAuth provider on mount. Stub an
  // anonymous provider so tests never reach the real cloud backend.
  const cloudOrigin = new URL(cloudChatUrl).origin;
  await page.route(`${cloudOrigin}/api/auth/get-session**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: "null",
    });
  });
  await page.route(
    `${cloudOrigin}/api/auth/.well-known/openid-configuration**`,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({
          authorization_endpoint: `${cloudOrigin}/api/auth/oauth2/authorize`,
          token_endpoint: `${cloudOrigin}/api/auth/oauth2/token`,
          userinfo_endpoint: `${cloudOrigin}/api/auth/oauth2/userinfo`,
          registration_endpoint: `${cloudOrigin}/api/auth/oauth2/register`,
        }),
      });
    }
  );

  return { calls, llmCalls, llmAuthorizations };
}

/**
 * Configure LLM API key for sampling/chat features.
 * Reusable across chat and sampling tests.
 */
export async function configureLLMAPI(page: Page): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY required for live chat");

  // Navigate to Chat tab
  await openTab(page, "chat", "Chat");

  // Open the LLM configuration dialog. Without any LLM the landing shows a
  // Configure button; when the managed Manufact cloud model is active (the
  // default), the composer's model badge opens the same dialog.
  const configureButton = page.getByTestId("chat-configure-api-key-button");
  const modelBadge = page.getByTestId("chat-model-badge").first();
  await expect(configureButton.or(modelBadge)).toBeVisible();
  if (await configureButton.isVisible()) {
    await configureButton.click();
  } else {
    await modelBadge.click();
  }
  const dialog = page.getByTestId("chat-config-dialog");
  await expect(dialog).toBeVisible();

  // The managed-cloud layout adds a "Manufact cloud | API key" switch.
  const apiKeyTab = dialog.getByRole("tab", { name: "API key" });
  if (await apiKeyTab.isVisible()) {
    await apiKeyTab.click();
  }

  // Check the provider before entering its key so it goes to the right API.
  const provider = dialog.getByRole("combobox");
  await provider.click();
  await page.getByRole("option", { name: "Anthropic" }).click();
  await expect(provider).toContainText("Anthropic");
  await dialog.getByTestId("chat-config-api-key-input").fill(apiKey);

  // Search by API ID. The picker renders Anthropic's display name.
  await dialog.getByTestId("chat-config-model-select").click();
  await page.getByPlaceholder("Search models...").fill("claude-haiku-5-5");
  await page.getByRole("option", { name: /haiku[ -]5[.-]5/i }).click();

  // Save configuration
  await dialog.getByTestId("chat-config-save-button").click();
  await expect(dialog).not.toBeVisible();
}
