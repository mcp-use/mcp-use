import { expect, test, type Page, type Request } from "@playwright/test";
import {
  configureLLMAPI,
  connectToConformanceServer,
  countRpcMessages,
  mcpJsonRpc,
  navigateToTools,
  openRpcPanel,
  tabCountBadge,
  tabLocator,
} from "./helpers/connection";

/**
 * Connection-ready precondition for sampling/elicitation tools.
 * Fails distinctly when the session is disconnected before we can assert toasts.
 */
async function expectCallbackToolReady(page: Page) {
  await expect(page.getByTestId("tool-execution-execute-button")).toBeEnabled();
}

/**
 * Pending-request precondition: tab badge updates from pending*Requests when
 * the client callback enqueues a request — independent of toast rendering.
 * Distinguishes wire/handler failures from toast-render failures.
 */
async function expectPendingRequestEnqueued(
  page: Page,
  kind: "sampling" | "elicitation"
) {
  // Desktop replaces Execute with Cancel; mobile keeps Execute disabled because
  // its ToolExecutionPanel does not receive an onCancel callback.
  const executingControl = page.locator(
    [
      '[data-testid="tool-execution-cancel-button"]:visible',
      '[data-testid="tool-execution-execute-button"]:visible:disabled',
    ].join(", ")
  );
  await expect(executingControl).toBeVisible({ timeout: 5000 });

  // The sidebar renders the pending count beside the Sampling/Elicitation tab
  await expect(tabCountBadge(page, kind)).toHaveText("1", { timeout: 5000 });
}

test.describe("Inspector MCP Server Connections", () => {
  test.beforeEach(async ({ page, context }) => {
    // Clear localStorage and cookies before each test
    await context.clearCookies();
    await page.goto("http://localhost:3000/inspector");
    await page.evaluate(() => localStorage.clear());

    // Connect to server using helper
    await connectToConformanceServer(page);

    // Navigate to Tools tab
    await navigateToTools(page);
  });

  test("server should still be there after page refresh", async ({ page }) => {
    // go to home
    await page.goto("http://localhost:3000/inspector");

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "ConformanceTestServer" })
    ).toBeVisible();
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible();
  });

  test("shows protocol selection in the connect form", async ({ page }) => {
    await page.goto("http://localhost:3000/inspector");

    const protocolSelect = page.getByTestId(
      "connection-form-protocol-mode-select"
    );
    await expect(protocolSelect).toContainText("Auto");
    await protocolSelect.click();
    await expect(
      page.getByRole("option", { name: "Legacy (2025-11-25)" })
    ).toBeVisible();
    await expect(
      page.getByRole("option", { name: "Modern (2026-07-28)" })
    ).toBeVisible();
  });

  test("shows protocol selection in the Configuration modal", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");
    await page.getByTestId("connection-form-config-button").click();

    const configurationDialog = page.getByRole("dialog");
    await expect(configurationDialog).toBeVisible();
    await expect(
      configurationDialog.getByText("Protocol Version", { exact: true })
    ).toBeVisible();
  });

  test("shows Configuration as the second connection settings card", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");
    await page.getByTestId("server-tile-settings").click();

    await expect(page.locator('[data-slot="card-title"]')).toHaveText([
      "Endpoint",
      "Configuration",
      "Authentication",
      "Custom Headers",
    ]);
  });

  test("shows the Skills tab disabled when the server has no Skills extension", async ({
    page,
  }) => {
    // The conformance server does not advertise Skills over MCP, so the tab is
    // rendered but disabled, with the reason in its tooltip/title.
    const skillsTab = tabLocator(page, "skills");
    await expect(skillsTab).toBeVisible();
    await expect(skillsTab).not.toContainText(/\d/);
    await expect(skillsTab).toHaveAttribute("aria-disabled", "true");
    await expect(skillsTab).toHaveAttribute(
      "title",
      /does not advertise the Skills over MCP extension/
    );
    // Tools stays the active tab because the disabled control ignores clicks.
    await expect(tabLocator(page, "tools")).toHaveAttribute(
      "data-active",
      "true"
    );
  });

  test("new servers appear first and the scroll area keeps bottom spacing", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");

    const scrollArea = page.getByTestId("connected-servers-scroll");
    await expect(scrollArea).toHaveCSS("padding-bottom", "24px");

    const newestUrl = "https://newest.invalid/mcp";
    await page.getByTestId("connection-form-url-input").fill(newestUrl);
    await page.getByTestId("connection-form-connect-button").click();

    const newestTile = page.getByTestId(`server-tile-${newestUrl}`);
    await expect(newestTile).toBeVisible();
    const serverTiles = page.locator(
      '[data-testid^="server-tile-"][data-testid*="//"]'
    );
    await expect(serverTiles.first()).toHaveAttribute(
      "data-testid",
      `server-tile-${newestUrl}`
    );
  });

  test("server should not be there after removing it", async ({ page }) => {
    // go to home
    await page.goto("http://localhost:3000/inspector");
    await page.getByTestId("server-tile-remove").click();
    await expect(
      page.getByRole("heading", { name: "ConformanceTestServer" })
    ).not.toBeVisible();
    await expect(
      page.getByTestId("server-tile-status-ready")
    ).not.toBeVisible();

    // refresh and verify server is not there
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "ConformanceTestServer" })
    ).not.toBeVisible();
  });

  test("server info tab should display server metadata and capabilities", async ({
    page,
  }) => {
    // go to home
    await page.goto("http://localhost:3000/inspector");

    // Open the server metadata tab from the dashboard tile
    await page.getByTestId("server-tile-info").click();

    // Verify metadata tab opens
    await expect(page.getByTestId("server-info-modal")).toBeVisible();
    await expect(page.getByTestId("server-info-modal-title")).toContainText(
      "Server Metadata"
    );

    // Verify server name is displayed
    await expect(page.getByTestId("server-info-name")).toBeVisible();
    await expect(page.getByTestId("server-info-name")).toContainText(
      "ConformanceTestServer"
    );

    // Verify capabilities JSON is displayed
    await expect(page.getByTestId("server-info-capabilities")).toBeVisible();
    await expect(
      page.getByTestId("server-info-capabilities-json")
    ).toBeVisible();
    await expect(
      page.getByTestId("server-info-capabilities-json")
    ).toContainText('"tools"');

    // // Close the modal by clicking outside or ESC
    // await page.keyboard.press("Escape"); // for some reason the copy url tooltip is focused so we need to press ESC twice
    // await page.keyboard.press("Escape");
    // await expect(page.getByTestId("server-info-modal")).not.toBeVisible();
  });

  test("should reconnect server from dashboard tile", async ({ page }) => {
    await page.goto("http://localhost:3000/inspector");

    await page.getByTestId("server-tile-reconnect").click();

    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });

    await page.getByTestId("server-tile-http://localhost:3002/mcp").click();
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible();
    await page.getByTestId("tool-item-test_simple_text").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await page.getByTestId("tool-param-message").fill("Reconnect check");
    await page.getByTestId("tool-execution-execute-button").click();
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Echo: Reconnect check");
  });

  test("should update connection settings from dashboard tile", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");

    await page.getByTestId("server-tile-settings").click();

    await expect(page.getByTestId("connection-form-url-input")).toBeVisible();
    await expect(page.getByTestId("connection-form-url-input")).toHaveValue(
      "http://localhost:3002/mcp"
    );

    // The Connection Settings tab renders the configuration fields inline.
    await expect(
      page.getByTestId("config-dialog-request-timeout-input")
    ).toBeVisible();
    await page.getByTestId("config-dialog-request-timeout-input").fill("60000");

    await page.getByTestId("connection-form-save-button").click();

    await expect(
      page.getByText("Connection settings updated").first()
    ).toBeVisible({
      timeout: 3000,
    });

    // Saving keeps you on the Connection Settings tab; check the dashboard.
    await page.goto("http://localhost:3000/inspector");
    await expect(
      page.getByRole("heading", { name: "ConformanceTestServer" })
    ).toBeVisible();
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });
  });

  test("should save and use a server alias from edit connection settings without interrupting the connection", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible();

    const initializeRequests: Request[] = [];
    const trackInitialize = (request: Request) => {
      if (request.method() !== "POST") return;
      try {
        const body = request.postDataJSON();
        const messages = Array.isArray(body) ? body : [body];
        if (messages.some((message) => message?.method === "initialize")) {
          initializeRequests.push(request);
        }
      } catch {
        // Ignore non-JSON requests, such as telemetry.
      }
    };
    page.on("request", trackInitialize);

    await page.getByTestId("server-tile-settings").click();

    // The form is populated asynchronously from the connection; typing before
    // that lands gets overwritten. Wait for the initial value first.
    const aliasInput = page.getByTestId("connection-form-alias-input");
    await expect(aliasInput).toHaveValue("http://localhost:3002/mcp");
    await aliasInput.fill("QA Conformance");
    await page.getByTestId("connection-form-save-button").click();

    await expect(
      page.getByText("Connection settings updated").first()
    ).toBeVisible({
      timeout: 3000,
    });
    // The toast fires before the metadata update is applied; wait for the
    // header's server switcher to pick up the alias before navigating.
    await expect(
      page.getByRole("button", { name: /QA Conformance/ }).first()
    ).toBeVisible({ timeout: 10000 });

    // Client-side navigation preserves the active MCP session.
    await page.getByRole("link", { name: /mcp-use.*Inspector/ }).click();
    await expect(
      page.getByRole("heading", { name: "QA Conformance" })
    ).toBeVisible();

    await page.getByTestId("server-tile-http://localhost:3002/mcp").click();
    // The last active tab (Connection Settings) is restored; go to Tools.
    await tabLocator(page, "tools").click();
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible();
    await page.getByTestId("tool-item-test_simple_text").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await page.getByTestId("tool-param-message").fill("Alias check");
    await page.getByTestId("tool-execution-execute-button").click();
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Echo: Alias check");
    expect(initializeRequests).toHaveLength(0);
    page.off("request", trackInitialize);

    await page.goto("http://localhost:3000/inspector");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "QA Conformance" })
    ).toBeVisible();
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });
  });

  test("should update request timeout in connection settings tab", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");

    await page.getByTestId("server-tile-settings").click();

    await expect(page.getByTestId("connection-form-url-input")).toBeVisible();
    await expect(page.getByTestId("connection-form-url-input")).toHaveValue(
      "http://localhost:3002/mcp"
    );

    await expect(
      page.getByTestId("config-dialog-request-timeout-input")
    ).toBeVisible();
    await page.getByTestId("config-dialog-request-timeout-input").fill("45000");

    await page.getByTestId("connection-form-save-button").click();

    await expect(
      page.getByText("Connection settings updated").first()
    ).toBeVisible({
      timeout: 3000,
    });
  });

  test("should reconnect after updating connection settings", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");

    await page.getByTestId("server-tile-settings").click();
    await expect(page.getByTestId("connection-form-url-input")).toHaveValue(
      "http://localhost:3002/mcp"
    );

    await page.getByTestId("config-dialog-request-timeout-input").fill("30000");
    await page.getByTestId("connection-form-save-button").click();

    await expect(
      page.getByText("Connection settings updated").first()
    ).toBeVisible({
      timeout: 3000,
    });

    await page.goto("http://localhost:3000/inspector");
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });

    await page.getByTestId("server-tile-http://localhost:3002/mcp").click();
    await page.getByTestId("tool-item-test_simple_text").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await page.getByTestId("tool-param-message").fill("After settings update");
    await page.getByTestId("tool-execution-execute-button").click();
    const textContent = page.getByTestId("tool-execution-results-text-content");
    await expect(textContent).toBeVisible({ timeout: 10000 });
    await expect(textContent).toContainText("Echo: After settings update");
  });

  test("should persist legacy protocol mode and reconnect", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");

    await page.getByTestId("server-tile-settings").click();
    await page.getByTestId("connection-settings-protocol-mode-select").click();
    await page.getByRole("option", { name: "Legacy (2025-11-25)" }).click();
    await page.getByTestId("connection-form-save-button").click();

    await expect(
      page.getByText("Connection settings updated").first()
    ).toBeVisible({ timeout: 3000 });

    await page.goto("http://localhost:3000/inspector");
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });

    const storedProtocol = await page.evaluate(() => {
      const stored = JSON.parse(
        localStorage.getItem("mcp-inspector-connections") || "{}"
      );
      return stored["http://localhost:3002/mcp"]?.protocolNegotiation;
    });
    expect(storedProtocol).toBe("legacy");

    await page.reload();
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });
    await page.getByTestId("server-tile-settings").click();
    await expect(
      page.getByTestId("connection-settings-protocol-mode-select")
    ).toContainText("Legacy (2025-11-25)");
  });

  test("should show red when URL is invalid, then green after reconnecting from connection settings tab", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/inspector");

    await page.getByTestId("server-tile-settings").click();
    // The dashboard's Connect form has the same (empty) URL input and stays
    // mounted until the view transition to the settings tab finishes. Wait
    // for the connection's URL so the edit can't land in the dashboard form.
    await expect(page.getByTestId("connection-form-url-input")).toHaveValue(
      "http://localhost:3002/mcp"
    );

    await page.getByTestId("connection-form-url-input").fill("");
    await page
      .getByTestId("connection-form-url-input")
      .fill("http://localhost:29999/mcp");
    await page.getByTestId("connection-form-save-button").click();
    await expect(
      page.getByText("Connection settings updated").first()
    ).toBeVisible({ timeout: 5000 });

    await page.goto("http://localhost:3000/inspector");
    await expect(page.getByTestId("server-tile-status-failed")).toBeVisible({
      timeout: 10000,
    });
    const inlineError = page.getByTestId("server-tile-error");
    await expect(inlineError).toBeVisible();
    await expect(inlineError).toContainText("Connection failed");
    await expect(
      inlineError.getByRole("button", { name: "Copy error" })
    ).toBeVisible();
    await expect(page.getByTestId("server-tile-local-recovery")).toHaveCount(0);

    await page.getByTestId("server-tile-settings").click();
    await expect(page.getByTestId("connection-form-url-input")).toHaveValue(
      "http://localhost:29999/mcp"
    );
    await page.getByTestId("connection-form-url-input").fill("");
    await page
      .getByTestId("connection-form-url-input")
      .fill("http://localhost:3002/mcp");
    await page.getByTestId("connection-form-save-button").click();

    const toast = page.getByText("Connection settings updated").first();
    await expect(toast).toBeVisible({ timeout: 10000 });
    await expect(toast).toBeHidden({ timeout: 10000 });

    await page.goto("http://localhost:3000/inspector");
    await expect(page.getByTestId("server-tile-status-ready")).toBeVisible({
      timeout: 10000,
    });

    await page.getByTestId("server-tile-http://localhost:3002/mcp").click();
    await page.getByTestId("tool-item-test_simple_text").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await page.getByTestId("tool-param-message").fill("Reconnected");
    await page.getByTestId("tool-execution-execute-button").click();
    const textContent = page.getByTestId("tool-execution-results-text-content");
    await expect(textContent).toBeVisible({ timeout: 10000 });
    await expect(textContent).toContainText("Echo: Reconnected");
  });

  test("test_simple_text - should accept message param and echo it", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_simple_text").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Fill message parameter
    await expect(page.getByTestId("tool-param-message")).toBeVisible();
    await page.getByTestId("tool-param-message").fill("Hello from test");

    // Execute tool
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains echoed message
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Echo: Hello from test");
  });

  test("test_typed_arguments - should submit boolean/array/object as typed values", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_typed_arguments").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    await expect(page.getByTestId("tool-param-flag")).toBeVisible();
    await page.getByTestId("tool-param-flag").fill("true");

    await expect(page.getByTestId("tool-param-tags")).toBeVisible();
    await page.getByTestId("tool-param-tags").fill('["alpha","beta"]');

    await expect(page.getByTestId("tool-param-config")).toBeVisible();
    await page
      .getByTestId("tool-param-config")
      .fill('{"mode":"strict","count":2}');

    await page.getByTestId("tool-execution-execute-button").click();

    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByTestId("tool-result-format-toggle-0")).toBeVisible();
    await page.getByTestId("tool-result-format-toggle-0").click();
    const resultsContent = page.getByTestId("tool-execution-results-content");
    await expect(
      resultsContent.getByText('"flagType": "boolean"')
    ).toBeVisible();
    await expect(resultsContent.getByText('"tagsIsArray": true')).toBeVisible();
    await expect(
      resultsContent.getByText('"configIsObject": true')
    ).toBeVisible();
    await expect(resultsContent.getByText('"flag": true')).toBeVisible();
    await expect(resultsContent.getByText('"alpha",')).toBeVisible();
    await expect(resultsContent.getByText('"beta"')).toBeVisible();
    await expect(resultsContent.getByText('"mode": "strict",')).toBeVisible();
    await expect(resultsContent.getByText('"count": 2')).toBeVisible();
  });

  test("test_image_content - should return image content", async ({ page }) => {
    await page.getByTestId("tool-item-test_image_content").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains image content type
    await expect(
      page.getByTestId("tool-execution-results-image-content")
    ).toBeVisible();
  });

  test("test_audio_content - should return audio content", async ({ page }) => {
    await page.getByTestId("tool-item-test_audio_content").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains audio content type
    await expect(
      page.getByTestId("tool-execution-results-audio-content")
    ).toBeVisible();
  });

  test("test_embedded_resource - should return embedded resource", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_embedded_resource").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains resource content
    await expect(
      page.getByTestId("tool-execution-results-resource-uri")
    ).toContainText("test://embedded");
    await expect(
      page.getByTestId("tool-execution-results-mime-type")
    ).toBeVisible();
    await expect(
      page.getByTestId("tool-execution-results-resource-text-content")
    ).toContainText("This is embedded resource content");
  });

  test("test_multiple_content_types - should return mixed content", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_multiple_content_types").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains text, image, and resource
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Multiple content types test:");
    await expect(
      page.getByTestId("tool-execution-results-image-content")
    ).toBeVisible();
    await expect(
      page.getByTestId("tool-execution-results-resource-uri")
    ).toContainText("test://mixed-content-resource");
  });

  test("test_tool_with_logging - should show log messages", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_tool_with_logging").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains completion message
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Tool execution completed with logging");

    // Open the RPC panel (sidebar switch) and verify the log notifications.
    // The conformance server sends 3 notifications/message frames; the panel
    // coalesces consecutive same-method notifications into one "×N" row.
    await openRpcPanel(page);
    const logRows = page.getByTestId("rpc-message-notifications-message");
    await expect(logRows.first()).toBeVisible({ timeout: 5000 });
    expect(await countRpcMessages(logRows)).toBeGreaterThanOrEqual(3);
  });

  test("test_tool_with_progress - should accept steps param and show progress", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_tool_with_progress").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Fill steps parameter
    await expect(page.getByTestId("tool-param-steps")).toBeVisible();
    await page.getByTestId("tool-param-steps").fill("3");

    // Execute tool
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains completion message with step count
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Completed 3 steps");

    // Open the RPC panel and verify the progress notifications (one per step).
    // Consecutive notifications/progress frames coalesce into a single "×N" row.
    await openRpcPanel(page);
    const progressRows = page.getByTestId("rpc-message-notifications-progress");
    await expect(progressRows.first()).toBeVisible({ timeout: 5000 });
    expect(await countRpcMessages(progressRows)).toBeGreaterThanOrEqual(3);
  });

  test("test_sampling - should accept prompt param and handle sampling request", async ({
    page,
  }) => {
    // The stateless conformance server cannot deliver server-to-client
    // requests (see examples/conformance/expected-failures.yml:
    // tools-call-sampling), and modern connections do not advertise sampling
    // at all. Sampling coverage needs a stateful legacy fixture.
    test.skip(
      true,
      "Stateless conformance server cannot serve legacy sampling requests"
    );
    await page.getByTestId("tool-item-test_sampling").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await expectCallbackToolReady(page);

    // Fill prompt parameter
    await expect(page.getByTestId("tool-param-prompt")).toBeVisible();
    await page.getByTestId("tool-param-prompt").fill("Test prompt");

    // Execute tool
    await page.getByTestId("tool-execution-execute-button").click();

    // Pending request enqueued (wire/handler) before toast (render) assertion
    await expectPendingRequestEnqueued(page, "sampling");

    // Wait for sampling toast to appear and click Approve
    const approveButton = page.getByTestId("sampling-toast-approve");
    await expect(approveButton).toBeVisible({ timeout: 5000 });
    await approveButton.click();

    // Verify response contains the expected "positive" text from the default sampling response
    const textContent = page.getByTestId("tool-execution-results-text-content");
    await expect(textContent).toBeVisible({ timeout: 10000 });
    await expect(textContent).toContainText("positive");
  });

  test("test_sampling - should generate response with LLM", async ({
    page,
  }) => {
    // Skip if no API key available
    const apiKey = process.env.ANTHROPIC_API_KEY || "";
    if (!apiKey) {
      test.skip();
      return;
    }

    // The stateless conformance server cannot deliver server-to-client
    // requests (see examples/conformance/expected-failures.yml:
    // tools-call-sampling), and modern connections do not advertise sampling
    // at all. Sampling coverage needs a stateful legacy fixture.
    test.skip(
      true,
      "Stateless conformance server cannot serve legacy sampling requests"
    );

    // Configure LLM first
    await configureLLMAPI(page);

    await tabLocator(page, "tools").click();
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible();

    // Execute sampling tool
    await page.getByTestId("tool-item-test_sampling").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await expectCallbackToolReady(page);
    await expect(page.getByTestId("tool-param-prompt")).toBeVisible();
    await page
      .getByTestId("tool-param-prompt")
      .fill("Analyze sentiment: how are you? reply positive");
    await page.getByTestId("tool-execution-execute-button").click();

    // Pending request enqueued (wire/handler) before toast (render) assertion
    await expectPendingRequestEnqueued(page, "sampling");

    // Wait for sampling toast and click "View Details"
    const viewDetailsButton = page.getByTestId("sampling-toast-view-details");
    await expect(viewDetailsButton).toBeVisible({ timeout: 5000 });
    await viewDetailsButton.click();

    // Verify we're on the Sampling tab
    await expect(page.getByRole("heading", { name: "Sampling" })).toBeVisible();

    // Switch to LLM mode
    await page.getByTestId("sampling-response-mode-select").click();
    await page.getByTestId("sampling-response-mode-llm").click();

    // Wait for LLM to be available (button should appear instead of "not configured" message)
    await expect(page.getByTestId("sampling-generate-llm-button")).toBeVisible({
      timeout: 5000,
    });

    // Click Generate with LLM
    await page.getByTestId("sampling-generate-llm-button").click();

    // Wait for generation to complete
    await expect(page.getByTestId("sampling-generating")).toBeVisible();
    await expect(page.getByTestId("sampling-generating")).not.toBeVisible({
      timeout: 30000, // LLM might take time
    });

    // Verify form fields are populated with LLM response
    const modelInput = page.getByTestId("sampling-model-input");
    await expect(modelInput).not.toHaveValue("stub-model");

    const textContent = page.getByTestId("sampling-text-content");
    await expect(textContent).not.toBeEmpty();

    // Approve the response
    await page.getByTestId("sampling-approve-button").click();

    // Wait for success toast and click "View Tool Result"
    const viewToolResultButton = page.getByTestId("sampling-view-tool-result");
    await expect(viewToolResultButton).toBeVisible({ timeout: 5000 });
    await viewToolResultButton.click();

    // Verify we're back on the Tools tab
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible({
      timeout: 3000,
    });

    // Verify tool execution completes
    const textContentResult = page.getByTestId(
      "tool-execution-results-text-content"
    );
    await expect(textContentResult).toBeVisible({ timeout: 10000 });
  });

  test("test_elicitation - should handle elicitation flow and accept request", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_elicitation").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await expectCallbackToolReady(page);

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Pending request enqueued (wire/handler) before toast (render) assertion
    await expectPendingRequestEnqueued(page, "elicitation");

    // Wait for elicitation toast to appear and click View Details
    const viewDetailsButton = page.getByTestId(
      "elicitation-toast-view-details"
    );
    await expect(viewDetailsButton).toBeVisible({ timeout: 5000 });
    await viewDetailsButton.click();

    // Verify we're on the Elicitation tab
    await expect(page.getByTestId("elicitation-tab-header")).toBeVisible({
      timeout: 3000,
    });

    // Verify there's 1 elicitation request item in the sidebar
    await expect(page.getByTestId("elicitation-request-item-0")).toBeVisible();

    // Wait for form fields to be visible and ready
    const nameField = page.getByTestId("elicitation-field-name");
    const ageField = page.getByTestId("elicitation-field-age");
    await expect(nameField).toBeVisible();
    await expect(ageField).toBeVisible();

    // Fill in the form fields
    await nameField.fill("TestUser");

    // For number input, use keyboard to select all and replace
    await ageField.click();
    await page.keyboard.press("Meta+a");
    await page.keyboard.type("25");

    // Click the Accept button
    await page.getByTestId("elicitation-accept-button").click();

    // Wait for "View Tool Result" toast button and click it
    const viewToolResultButton = page.getByTestId(
      "elicitation-view-tool-result"
    );
    await expect(viewToolResultButton).toBeVisible({ timeout: 5000 });
    await viewToolResultButton.click();

    // Verify we're back on the Tools tab
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible({
      timeout: 3000,
    });

    // Verify the result contains the values we filled in
    const textContent = page.getByTestId("tool-execution-results-text-content");
    await expect(textContent).toBeVisible({ timeout: 10000 });
    await expect(textContent).toContainText("Received: TestUser, age 25");
  });

  test("test_elicitation_sep1034_defaults - should handle elicitation with defaults and accept", async ({
    page,
  }) => {
    await page
      .getByTestId("tool-item-test_elicitation_sep1034_defaults")
      .click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await expectCallbackToolReady(page);

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Pending request enqueued (wire/handler) before toast (render) assertion
    await expectPendingRequestEnqueued(page, "elicitation");

    // Wait for elicitation toast to appear and click View Details
    const viewDetailsButton = page.getByTestId(
      "elicitation-toast-view-details"
    );
    await expect(viewDetailsButton).toBeVisible({ timeout: 5000 });
    await viewDetailsButton.click();

    // Verify we're on the Elicitation tab
    await expect(page.getByTestId("elicitation-tab-header")).toBeVisible({
      timeout: 3000,
    });

    // Verify there's 1 elicitation request item in the sidebar
    await expect(page.getByTestId("elicitation-request-item-0")).toBeVisible();

    // Wait for form fields to be visible with default values
    const nameField = page.getByTestId("elicitation-field-name");
    const ageField = page.getByTestId("elicitation-field-age");
    const scoreField = page.getByTestId("elicitation-field-score");
    const statusField = page.getByTestId("elicitation-field-status");
    const verifiedField = page.getByTestId("elicitation-field-verified");

    await expect(nameField).toBeVisible();
    await expect(ageField).toBeVisible();

    await expect(nameField).toHaveValue("John Doe");
    await expect(ageField).toHaveValue("30");
    await expect(scoreField).toHaveValue("95.5");
    await expect(statusField).toHaveValue("active");
    await expect(verifiedField).toBeChecked();

    await page.getByTestId("elicitation-accept-button").click();

    // Wait for "View Tool Result" toast button and click it
    const viewToolResultButton = page.getByTestId(
      "elicitation-view-tool-result"
    );
    await expect(viewToolResultButton).toBeVisible({ timeout: 5000 });
    await viewToolResultButton.click();

    // Verify we're back on the Tools tab
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible({
      timeout: 3000,
    });

    // Verify response contains the expected text with SEP-1034 defaults
    const textContent = page.getByTestId("tool-execution-results-text-content");
    await expect(textContent).toBeVisible({ timeout: 10000 });
    await expect(textContent).toContainText(
      "Elicitation completed: action=accept"
    );
    // The default values from the conformance server: John Doe, age 30, score 95.5, status active, verified true
    await expect(textContent).toContainText("John Doe");
  });

  test("test_elicitation_sep1330_enums - should handle all enum schema variants", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_elicitation_sep1330_enums").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();
    await expectCallbackToolReady(page);

    await page.getByTestId("tool-execution-execute-button").click();

    // Pending request enqueued (wire/handler) before toast (render) assertion
    await expectPendingRequestEnqueued(page, "elicitation");

    const viewDetailsButton = page.getByTestId(
      "elicitation-toast-view-details"
    );
    await expect(viewDetailsButton).toBeVisible({ timeout: 5000 });
    await viewDetailsButton.click();

    await expect(page.getByTestId("elicitation-tab-header")).toBeVisible({
      timeout: 3000,
    });
    await expect(page.getByTestId("elicitation-request-item-0")).toBeVisible();

    const untitledSingle = page.getByTestId("elicitation-field-untitledSingle");
    await expect(untitledSingle).toBeVisible();
    await untitledSingle.selectOption("option2");
    await expect(untitledSingle).toHaveValue("option2");

    const titledSingle = page.getByTestId("elicitation-field-titledSingle");
    await expect(titledSingle).toBeVisible();
    await titledSingle.selectOption("value1");
    await expect(titledSingle).toHaveValue("value1");

    const legacyEnum = page.getByTestId("elicitation-field-legacyEnum");
    await expect(legacyEnum).toBeVisible();
    await legacyEnum.selectOption("opt1");
    await expect(legacyEnum).toHaveValue("opt1");

    const untitledMulti = page.getByTestId("elicitation-field-untitledMulti");
    await expect(untitledMulti).toBeVisible();
    await untitledMulti.getByLabel("option1", { exact: true }).first().click();
    await untitledMulti.getByLabel("option3", { exact: true }).first().click();

    const titledMulti = page.getByTestId("elicitation-field-titledMulti");
    await expect(titledMulti).toBeVisible();
    await titledMulti.getByLabel("value1", { exact: true }).first().click();
    await titledMulti.getByLabel("value3", { exact: true }).first().click();

    await page.getByTestId("elicitation-accept-button").click();

    const viewToolResultButton = page.getByTestId(
      "elicitation-view-tool-result"
    );
    await expect(viewToolResultButton).toBeVisible({ timeout: 5000 });
    await viewToolResultButton.click();

    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible({
      timeout: 3000,
    });

    const textContent = page.getByTestId("tool-execution-results-text-content");
    await expect(textContent).toBeVisible({ timeout: 10000 });
    await expect(textContent).toContainText(
      "Elicitation completed: action=accept"
    );

    // Ensure selected enum values were submitted correctly.
    await expect(textContent).toContainText('"untitledSingle":"option2"');
    await expect(textContent).toContainText('"titledSingle":"value1"');
    await expect(textContent).toContainText('"legacyEnum":"opt1"');
    await expect(textContent).toContainText(
      '"untitledMulti":["option1","option3"]'
    );
    await expect(textContent).toContainText(
      '"titledMulti":["value1","value3"]'
    );
  });

  test("test_error_handling - should display error message", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-test_error_handling").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Execute tool (no parameters)
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify error is displayed
    await expect(
      page.getByText("This is an intentional error for testing")
    ).toBeVisible();
  });

  test("update_subscribable_resource - should accept newValue param and update resource", async ({
    page,
  }) => {
    await page.getByTestId("tool-item-update_subscribable_resource").click();
    await expect(
      page.getByTestId("tool-execution-execute-button")
    ).toBeVisible();

    // Fill newValue parameter
    await expect(page.getByTestId("tool-param-newValue")).toBeVisible();
    await page.getByTestId("tool-param-newValue").fill("Test update value");

    // Execute tool
    await page.getByTestId("tool-execution-execute-button").click();

    // Verify response contains update confirmation
    await expect(
      page.getByTestId("tool-execution-results-text-content")
    ).toContainText("Resource updated to: Test update value");
  });

  test("test_record_schema - inputSchema should preserve z.record additionalProperties and descriptions", async ({
    page,
  }) => {
    // Get the tools list directly from the MCP server via JSON-RPC
    const toolsList = await mcpJsonRpc<{ tools: any[] }>(page, "tools/list");

    // Find the test_record_schema tool
    const tool = toolsList.tools.find(
      (t: any) => t.name === "test_record_schema"
    );
    expect(tool).toBeDefined();

    const schema = tool.inputSchema;

    // Verify files property has additionalProperties as schema object (not false)
    expect(schema.properties.files.additionalProperties).toEqual({
      type: "string",
    });

    // Verify propertyNames is present for z.record()
    expect(schema.properties.files.propertyNames).toEqual({ type: "string" });

    // Verify files has description preserved
    expect(schema.properties.files.description).toContain(
      "A {path: code} object"
    );

    // Verify other properties have descriptions preserved
    expect(schema.properties.entryFile.description).toContain(
      "Entry file path"
    );
    expect(schema.properties.title.description).toContain("Title shown");
    expect(schema.properties.durationInFrames.description).toContain(
      "Total duration"
    );
    expect(schema.properties.fps.description).toContain("Frames per second");
    expect(schema.properties.width.description).toContain("Width in pixels");
    expect(schema.properties.height.description).toContain("Height in pixels");

    // Verify required array contains "files"
    expect(schema.required).toContain("files");
  });

  // Prompts tests
  test("test_simple_prompt - should execute prompt without arguments", async ({
    page,
  }) => {
    // Navigate to Prompts tab using role selector (handles collapsed/expanded states)
    await page.locator('[data-testid="tab-prompts"]:visible').first().click();
    await expect(page.getByRole("heading", { name: "Prompts" })).toBeVisible();

    // Select the prompt
    await page.getByTestId("prompt-item-test_simple_prompt").click();

    // Execute the prompt
    await page.getByTestId("prompt-execute-button").click();

    // Verify the output message
    await expect(page.getByTestId("prompt-message-content-0")).toContainText(
      "This is a simple prompt without any arguments"
    );
  });

  test("test_prompt_with_arguments - should fill args and execute", async ({
    page,
  }) => {
    // Navigate to Prompts tab using role selector (handles collapsed/expanded states)
    await page.locator('[data-testid="tab-prompts"]:visible').first().click();
    await expect(page.getByRole("heading", { name: "Prompts" })).toBeVisible();

    // Select the prompt
    await page.getByTestId("prompt-item-test_prompt_with_arguments").click();

    // Fill arguments
    await page.getByTestId("prompt-param-arg1").fill("value1");
    await page.getByTestId("prompt-param-arg2").fill("value2");

    // Execute the prompt
    await page.getByTestId("prompt-execute-button").click();

    // Verify the output contains the arguments
    await expect(page.getByTestId("prompt-message-content-0")).toContainText(
      "arg1='value1'"
    );
    await expect(page.getByTestId("prompt-message-content-0")).toContainText(
      "arg2='value2'"
    );
  });

  test("test_prompt_with_embedded_resource - should display resource", async ({
    page,
  }) => {
    // Navigate to Prompts tab using role selector (handles collapsed/expanded states)
    await page.locator('[data-testid="tab-prompts"]:visible').first().click();
    await expect(page.getByRole("heading", { name: "Prompts" })).toBeVisible();

    // Select the prompt
    await page
      .getByTestId("prompt-item-test_prompt_with_embedded_resource")
      .click();

    // Fill the resourceUri parameter
    await page
      .getByTestId("prompt-param-resourceUri")
      .fill("config://embedded");

    // Execute the prompt
    await page.getByTestId("prompt-execute-button").click();

    // Verify the output contains both text and resource
    await expect(page.getByTestId("prompt-message-content-0")).toContainText(
      "Here is the configuration"
    );
    // The second message should contain the resource with URI and JSON object
    const resourceContent = page.getByTestId("prompt-message-content-1");
    await expect(resourceContent).toBeVisible();
    await expect(resourceContent).toContainText("Resource:");
    await expect(resourceContent).toContainText("config://embedded");
    await expect(resourceContent).toContainText('"setting"');
    await expect(resourceContent).toContainText('"value"');
  });

  test("test_prompt_with_image - should display image content", async ({
    page,
  }) => {
    // Navigate to Prompts tab using role selector (handles collapsed/expanded states)
    await page.locator('[data-testid="tab-prompts"]:visible').first().click();
    await expect(page.getByRole("heading", { name: "Prompts" })).toBeVisible();

    // Select the prompt
    await page.getByTestId("prompt-item-test_prompt_with_image").click();

    // Execute the prompt
    await page.getByTestId("prompt-execute-button").click();

    // Verify the output contains text message
    await expect(page.getByTestId("prompt-message-content-0")).toContainText(
      "Here is a test image"
    );
    // The second message should be an image
    await expect(page.getByTestId("prompt-message-content-1")).toContainText(
      "Image:"
    );
  });

  // Resources tests
  test("static_text - should display text resource content", async ({
    page,
  }) => {
    // Navigate to Resources tab
    await page.locator('[data-testid="tab-resources"]:visible').first().click();
    await expect(
      page.getByRole("heading", { name: "Resources" })
    ).toBeVisible();

    // Select the static_text resource
    await page.getByTestId("resource-item-static_text").click();

    // Wait for result to load
    await expect(page.getByTestId("resource-result-json")).toBeVisible({
      timeout: 5000,
    });

    // Verify the JSON response contains the correct structure
    const resultContent = page.getByTestId("resource-result-json");
    await expect(resultContent).toContainText('"uri"');
    await expect(resultContent).toContainText("test://static-text");
    await expect(resultContent).toContainText('"mimeType"');
    await expect(resultContent).toContainText("text/plain");
    await expect(resultContent).toContainText('"text"');
    await expect(resultContent).toContainText("This is static text content");
  });

  test("static_binary - should display binary resource content", async ({
    page,
  }) => {
    // Navigate to Resources tab
    await page.locator('[data-testid="tab-resources"]:visible').first().click();
    await expect(
      page.getByRole("heading", { name: "Resources" })
    ).toBeVisible();

    // Select the static_binary resource
    await page.getByTestId("resource-item-static_binary").click();

    // Wait for result to load
    await expect(page.getByTestId("resource-result-json")).toBeVisible({
      timeout: 5000,
    });

    // Verify the JSON response contains the correct structure
    const resultContent = page.getByTestId("resource-result-json");
    await expect(resultContent).toContainText('"uri"');
    await expect(resultContent).toContainText("test://static-binary");
    await expect(resultContent).toContainText('"mimeType"');
    await expect(resultContent).toContainText("application/octet-stream");
    await expect(resultContent).toContainText('"blob"');
    await expect(resultContent).toContainText("AAECA//+/Q==");
  });

  test("subscribable_resource - should display updated resource content", async ({
    page,
  }) => {
    // Navigate to Resources tab
    await page.locator('[data-testid="tab-resources"]:visible').first().click();
    await expect(
      page.getByRole("heading", { name: "Resources" })
    ).toBeVisible();

    // Select the subscribable_resource
    await page.getByTestId("resource-item-subscribable_resource").click();

    // Wait for result to load
    await expect(page.getByTestId("resource-result-json")).toBeVisible({
      timeout: 5000,
    });

    // Verify the JSON response contains the updated value from the earlier test
    const resultContent = page.getByTestId("resource-result-json");
    await expect(resultContent).toContainText('"uri"');
    await expect(resultContent).toContainText("test://subscribable");
    await expect(resultContent).toContainText('"mimeType"');
    await expect(resultContent).toContainText("text/plain");
    await expect(resultContent).toContainText('"text"');
    await expect(resultContent).toContainText("Test update value");
  });
});
