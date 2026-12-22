import { describe, expect, it } from "vitest";
import { validate } from "../../../src/utils/elicitation.js";

// One Unicode code point, but two UTF-16 code units.
const ROCKET = "\u{1F680}";

function labelParams(rule: { minLength?: number; maxLength?: number }) {
  return {
    mode: "form" as const,
    message: "Label",
    requestedSchema: {
      type: "object" as const,
      properties: { label: { type: "string" as const, ...rule } },
      required: ["label"],
    },
  };
}

describe("validate() string length bounds", () => {
  it("accepts a single emoji for maxLength 1", () => {
    expect(validate(labelParams({ maxLength: 1 }), { label: ROCKET })).toEqual({
      valid: true,
    });
  });

  it("rejects a single emoji for minLength 2", () => {
    const result = validate(labelParams({ minLength: 2 }), { label: ROCKET });
    expect(result.valid).toBe(false);
    expect(result.errors?.[0]).toContain("label");
  });

  it("rejects two characters for maxLength 1", () => {
    const result = validate(labelParams({ maxLength: 1 }), { label: "AB" });
    expect(result.valid).toBe(false);
    expect(result.errors?.[0]).toContain("label");
  });

  it("accepts two characters for minLength 2", () => {
    expect(validate(labelParams({ minLength: 2 }), { label: "AB" })).toEqual({
      valid: true,
    });
  });

  it("counts code points in mixed text", () => {
    const value = `${ROCKET}A`;
    expect(validate(labelParams({ maxLength: 2 }), { label: value })).toEqual({
      valid: true,
    });
    expect(
      validate(labelParams({ maxLength: 1 }), { label: value }).valid
    ).toBe(false);
  });

  it("still reports type errors for non-string values", () => {
    const result = validate(labelParams({ maxLength: 1 }), { label: 42 });
    expect(result.valid).toBe(false);
    expect(result.errors?.[0]).toContain("label");
  });

  it("validates schemas without length rules as before", () => {
    const params = {
      mode: "form" as const,
      message: "Age",
      requestedSchema: {
        type: "object" as const,
        properties: { age: { type: "number" as const, minimum: 18 } },
        required: ["age"],
      },
    };
    expect(validate(params, { age: 21 })).toEqual({ valid: true });
    expect(validate(params, { age: 12 }).valid).toBe(false);
  });
});
