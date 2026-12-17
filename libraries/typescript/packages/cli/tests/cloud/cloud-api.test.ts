import { afterEach, describe, expect, it, vi } from "vitest";

import { cloudApiUrl } from "../../src/cloud/cloud-api.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cloud API endpoint configuration", () => {
  it("supports the v1 URL alias while preferring the v2-specific name", () => {
    vi.stubEnv("MCP_API_URL", "http://legacy.local:8000");
    expect(cloudApiUrl()).toBe("http://legacy.local:8000/api/v1");

    vi.stubEnv("MCP_USE_CLOUD_API_URL", "http://v2.local:9000/api/v1/");
    expect(cloudApiUrl()).toBe("http://v2.local:9000/api/v1");
  });
});
