import type { ElicitRequestFormParams } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import {
  acceptWithDefaults,
  applyDefaults,
  getDefaults,
} from "../../../src/utils/elicitation.js";

function tagsRequest(): ElicitRequestFormParams {
  return {
    mode: "form",
    message: "Choose tags",
    requestedSchema: {
      type: "object",
      properties: {
        tags: {
          type: "array",
          items: { type: "string", enum: ["red", "blue"] },
          default: ["red"],
        },
        name: { type: "string", default: "Ada" },
      },
    },
  } as ElicitRequestFormParams;
}

function schemaTagsDefault(params: ElicitRequestFormParams): unknown {
  const properties = params.requestedSchema.properties as Record<
    string,
    { default?: unknown }
  >;
  return properties.tags.default;
}

describe("elicitation defaults", () => {
  it("getDefaults returns array defaults the caller can edit without changing the schema", () => {
    const params = tagsRequest();

    const first = getDefaults(params);
    (first.tags as string[]).push("blue");

    expect(getDefaults(params)).toEqual({ tags: ["red"], name: "Ada" });
    expect(schemaTagsDefault(params)).toEqual(["red"]);
  });

  it("applyDefaults returns array defaults the caller can edit without changing the schema", () => {
    const params = tagsRequest();

    const merged = applyDefaults(params, { name: "Grace" });
    (merged.tags as string[]).push("blue");

    expect(applyDefaults(params)).toEqual({ tags: ["red"], name: "Ada" });
    expect(schemaTagsDefault(params)).toEqual(["red"]);
  });

  it("acceptWithDefaults returns array defaults the caller can edit without changing the schema", () => {
    const params = tagsRequest();

    const result = acceptWithDefaults(params);
    (result.content?.tags as string[]).push("blue");

    expect(acceptWithDefaults(params)).toEqual({
      action: "accept",
      content: { tags: ["red"], name: "Ada" },
    });
    expect(schemaTagsDefault(params)).toEqual(["red"]);
  });
});
