import { describe, expect, it } from "vitest";

import { chatgptViewOrigin } from "../../src/index.js";

describe("chatgptViewOrigin", () => {
  it("hashes the MCP endpoint into ChatGPT's view origin", async () => {
    await expect(chatgptViewOrigin("https://example.com/mcp")).resolves.toBe(
      "https://mcp-endpoint-c3d80a4ed901ee05b21755a88273b4a4.web-sandbox.oaiusercontent.com"
    );
  });

  it("treats a trailing slash as a different endpoint", async () => {
    await expect(chatgptViewOrigin("https://example.com/mcp/")).resolves.toBe(
      "https://mcp-endpoint-3738517512411cede5846dedc2148040.web-sandbox.oaiusercontent.com"
    );
  });
});
