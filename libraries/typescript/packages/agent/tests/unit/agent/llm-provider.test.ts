import { describe, expect, it } from "vitest";

import {
  createLLMFromString,
  isValidLLMString,
  parseLLMString,
} from "../../../src/agents/utils/llm_provider.js";

describe("parseLLMString", () => {
  it("splits on the first slash so model IDs may contain slashes", () => {
    expect(parseLLMString("groq/openai/gpt-oss-120b")).toEqual({
      provider: "groq",
      model: "openai/gpt-oss-120b",
    });
    expect(
      parseLLMString("groq/meta-llama/llama-4-scout-17b-16e-instruct")
    ).toEqual({
      provider: "groq",
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
    });
    expect(isValidLLMString("groq/openai/gpt-oss-120b")).toBe(true);
  });

  it("still parses provider/model strings without extra slashes", () => {
    expect(parseLLMString("OpenAI/gpt-4o")).toEqual({
      provider: "openai",
      model: "gpt-4o",
    });
  });

  it.each(["gpt-4o", "/gpt-4o", "openai/"])(
    "rejects %s, which lacks a provider or model",
    (llmString) => {
      expect(() => parseLLMString(llmString)).toThrow(
        /Invalid LLM string format/
      );
    }
  );

  it.each(["constructor/x", "__proto__/x"])(
    "rejects %s, which names an inherited property rather than a provider",
    (llmString) => {
      expect(() => parseLLMString(llmString)).toThrow(
        /Unsupported LLM provider/
      );
      expect(isValidLLMString(llmString)).toBe(false);
    }
  );
});

describe("createLLMFromString", () => {
  it("passes a model ID containing slashes to the provider unchanged", async () => {
    const llm = (await createLLMFromString(
      "openai/meta-llama/Llama-3.3-70B-Instruct",
      { apiKey: "test-key" }
    )) as unknown as { model: string };

    expect(llm.model).toBe("meta-llama/Llama-3.3-70B-Instruct");
  });
});
