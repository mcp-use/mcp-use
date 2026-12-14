import type { JSONRPCRequest } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import {
  MCPClient,
  type ClientExtension,
  type ClientExtensionContext,
} from "../../../src/index.js";
import { MCPClient as BrowserMCPClient } from "../../../src/index-browser.js";

const uri = "skill://billing/SKILL.md";
const manifest = "---\nname: billing\ndescription: Test skill\n---\n# Billing";
const skill = {
  uri,
  frontmatter: { name: "billing", description: "Test skill" },
  resources: [
    {
      uri,
      size: 55,
      digest:
        "sha256:bb48dea2be12405dbde41cd3c66b27469d646c2f87183ce16e0d990f3ad8636a",
    },
  ],
};

const dynamic = {
  uri: "skill://tax/SKILL.md",
  frontmatter: { name: "tax", description: "Tax" },
  resources: "dynamic",
};

function endpoint(getResult: object = dynamic) {
  const requests: JSONRPCRequest[] = [];
  let file = manifest;
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const message = (await new Request(input, init).json()) as JSONRPCRequest;
    requests.push(message);
    const respond = (result: object) =>
      Response.json({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          resultType: "complete",
          ttlMs: 0,
          cacheScope: "private",
          ...result,
        },
      });
    switch (message.method) {
      case "server/discover":
        return respond({
          supportedVersions: ["2026-07-28"],
          capabilities: {
            tools: {},
            resources: {},
            extensions: { "io.modelcontextprotocol/skills": {} },
          },
        });
      case "tools/list":
        return respond({ tools: [] });
      case "skills/list":
        return respond(
          message.params?.cursor === "more"
            ? { skills: [dynamic] }
            : { skills: [skill], nextCursor: "more" }
        );
      case "skills/get":
        return respond({ skill: getResult });
      case "resources/read":
        return respond({ contents: [{ uri, text: file }] });
      default:
        throw new Error(`Unexpected request: ${message.method}`);
    }
  };
  return {
    server: {
      url: "https://example.test/mcp",
      oauth: false,
      fetch,
      protocolNegotiation: { pin: "2026-07-28" },
    },
    requests,
    changeFile() {
      file = manifest.replace("Billing", "Changed");
    },
  };
}

describe("client extensions", () => {
  it.each([MCPClient, BrowserMCPClient])(
    "advertises installed extensions alongside explicit capabilities with %s",
    async (Client) => {
      const { server, requests } = endpoint();
      const events: ClientExtension = {
        id: "io.modelcontextprotocol/events",
        async setup(ctx: ClientExtensionContext) {
          await Promise.resolve();
          ctx.capability({ delivery: "poll" });
        },
      };
      const ui: ClientExtension = {
        id: "io.modelcontextprotocol/ui",
        setup(ctx) {
          ctx.capability({ mimeTypes: ["text/html"] });
        },
      };
      const client = new Client({
        mcpServers: {
          demo: {
            ...server,
            clientOptions: {
              extensions: [events, ui],
              capabilities: {
                views: true,
                extensions: { "example.org/extra": {} },
              },
            },
          },
        },
      });
      try {
        await client.connect("demo");
        expect(
          requests.find((r) => r.method === "tools/list")?.params?._meta
        ).toMatchObject({
          "io.modelcontextprotocol/clientCapabilities": {
            extensions: {
              "io.modelcontextprotocol/events": { delivery: "poll" },
              "io.modelcontextprotocol/ui": { mimeTypes: ["text/html"] },
              "example.org/extra": {},
            },
          },
        });
      } finally {
        await client.close();
      }
    }
  );

  it("preserves a missing resources field on older skills", async () => {
    const legacy = { uri: dynamic.uri, frontmatter: dynamic.frontmatter };
    const { server } = endpoint(legacy);
    const client = new MCPClient({ mcpServers: { demo: server } });
    try {
      const connection = await client.connect("demo");
      expect((await connection.getSkill(legacy.uri)).skill).toStrictEqual(
        legacy
      );
    } finally {
      await client.close();
    }
  });

  it("walks the full catalog and verifies files without changing one-page reads", async () => {
    const { server, changeFile } = endpoint();
    const client = new MCPClient({ mcpServers: { demo: server } });
    try {
      const connection = await client.connect("demo");
      await expect(connection.listSkills()).resolves.toMatchObject({
        skills: [{ uri: "skill://billing/SKILL.md" }],
        nextCursor: "more",
      });
      const page = await connection.listSkills("more");
      expect(page.skills[0]).not.toHaveProperty("resources");
      const tax = await connection.getSkill("skill://tax/SKILL.md");
      expect(tax.skill).not.toHaveProperty("resources");
      const skills = connection.skills;
      expect(skills?.supported).toBe(true);
      const catalog = await skills!.list();
      expect(catalog.skills.map((entry) => entry.uri)).toEqual([
        "skill://billing/SKILL.md",
        "skill://tax/SKILL.md",
      ]);
      expect(catalog.skills[1]?.resources).toBe("dynamic");
      await expect(skills!.read(catalog.skills[0]!)).resolves.toMatchObject({
        body: "# Billing",
        verified: true,
      });
      changeFile();
      await expect(skills!.read(catalog.skills[0]!)).rejects.toMatchObject({
        reason: "digest",
      });
      await connection.disconnect();
      expect(connection.skills).toBeUndefined();
    } finally {
      await client.close();
    }
  });
});
