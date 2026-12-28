import { describe, expect, it } from "vitest";
import {
  acceptWithDefaults,
  applyDefaults,
  getDefaults,
} from "../../../src/utils/elicitation.js";

const params = {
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
    },
  },
} as Parameters<typeof getDefaults>[0];

describe("elicitation array defaults", () => {
  it.each([
    ["getDefaults", () => getDefaults(params)],
    ["applyDefaults", () => applyDefaults(params)],
    ["acceptWithDefaults", () => acceptWithDefaults(params).content],
  ])("%s returns a copy", (_name, read) => {
    (read()?.tags as string[]).push("blue");

    expect(read()?.tags).toEqual(["red"]);
  });
});
