import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { MCPServer } from "../src/index.js";

const ok = () => ({ content: [{ type: "text" as const, text: "ok" }] });
const server = () => new MCPServer({ name: "schemas", version: "1" });

describe("schema registration", () => {
  it.each([
    ["inputSchema", { inputSchema: z.object({ at: z.date() }) }],
    ["schema", { schema: z.object({ at: z.date() }) }],
    ["outputSchema", { outputSchema: z.object({ n: z.bigint() }) }],
  ])(
    "rejects a tool %s with no JSON Schema form, naming the tool",
    (field, schemas) => {
      expect(() =>
        server().tool({ name: "bad", ...schemas }, ok as never)
      ).toThrow(new RegExp(`Tool "bad" ${field}`));
    }
  );

  it("rejects a prompt schema with no JSON Schema form, naming the prompt", () => {
    expect(() =>
      server().prompt(
        { name: "bad", schema: z.object({ at: z.date() }) },
        () => ({
          messages: [],
        })
      )
    ).toThrow(/Prompt "bad" schema/);
  });

  it("leaves schemas without ~standard.jsonSchema to the SDK", () => {
    const schema = {
      "~standard": {
        version: 1,
        vendor: "custom",
        validate: (value: unknown) => ({ value }),
      },
    };
    expect(() =>
      server().tool({ name: "custom", inputSchema: schema as never }, ok)
    ).not.toThrow();
  });

  it("registers and lists schemas that only convert in their own direction or come as raw shapes", async () => {
    const app = server();
    app.tool(
      {
        name: "parse",
        inputSchema: z.object({ n: z.string().transform(Number) }),
        outputSchema: z.object({ n: z.number() }),
      },
      ({ n }) => ({ content: [], structuredContent: { n } })
    );
    app.tool(
      { name: "raw", inputSchema: { text: z.string() } as never },
      ok as never
    );
    app.prompt(
      { name: "greet", schema: z.object({ who: z.string() }) },
      () => ({
        messages: [],
      })
    );
    const { url } = await app.listen(0);
    const client = new Client({ name: "c", version: "1" });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(url)));
      expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(
        ["parse", "raw"]
      );
      expect(
        (await client.listPrompts()).prompts.map((prompt) => prompt.name)
      ).toEqual(["greet"]);
    } finally {
      await client.close();
      await app.close();
    }
  });
});
