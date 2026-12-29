import { useCallback, useMemo, useState } from "react";
import type { Tool } from "@mcp-use/client/react";
import {
  coerceExecutionArgByType,
  coerceTextInputValueByType,
  getToolPropertyType,
} from "./schema-utils";

function defaults(tool: Tool | null) {
  const values: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(
    tool?.inputSchema?.properties ?? {}
  )) {
    const value = (prop as { default?: unknown }).default;
    if (value !== undefined) values[key] = value;
  }
  return values;
}

export function useToolArguments(
  selectedTool: Tool | null,
  initial?: Record<string, unknown>
) {
  const [toolArgs, setToolArgs] = useState(
    () => initial ?? defaults(selectedTool)
  );
  const [setFields, setSetFields] = useState(
    () => new Set(Object.keys(toolArgs))
  );
  const [sendEmptyFields, setSendEmptyFields] = useState(new Set<string>());
  const reset = useCallback((tool: Tool, values = defaults(tool)) => {
    setToolArgs(values);
    setSetFields(new Set(Object.keys(values)));
    setSendEmptyFields(new Set());
  }, []);
  const handleArgChange = useCallback(
    (key: string, value: string) => {
      const rootSchema = (selectedTool?.inputSchema || {}) as Record<
        string,
        unknown
      >;
      const prop = selectedTool?.inputSchema?.properties?.[key];
      const expectedType = prop
        ? getToolPropertyType(prop, rootSchema)
        : "string";

      let processedValue: unknown;
      if (expectedType === "object" || expectedType === "array") {
        processedValue = value;
      } else if (expectedType === "string") {
        processedValue = value;
      } else {
        processedValue = coerceTextInputValueByType(value, expectedType);
      }

      setToolArgs((prev) => ({ ...prev, [key]: processedValue }));

      // Treat as empty: blank input. "{}" and "[]" are explicit values, not empty.
      const trimmed = String(value).trim();
      const isEmpty = trimmed === "";

      setSetFields((prev) => {
        const next = new Set(prev);
        if (isEmpty) {
          next.delete(key);
        } else {
          next.add(key);
        }
        return next;
      });

      // Clear "send empty" intent when user edits the field
      setSendEmptyFields((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    },
    [selectedTool]
  );

  const handleToggleEmpty = useCallback(
    (
      key: string,
      expectedType: "string" | "object" | "array",
      pressed: boolean
    ) => {
      if (pressed) {
        const emptyValue =
          expectedType === "array"
            ? "[]"
            : expectedType === "object"
              ? "{}"
              : "";
        setToolArgs((prev) => ({ ...prev, [key]: emptyValue }));
        setSetFields((prev) => new Set(prev).add(key));
        setSendEmptyFields((prev) => new Set(prev).add(key));
      } else {
        setSendEmptyFields((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
        setSetFields((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    []
  );

  // Payload that will actually be sent (for copy, display)
  const payloadToSend = useMemo(() => {
    if (!selectedTool?.inputSchema?.properties) return {};
    const rootSchema = (selectedTool.inputSchema || {}) as Record<
      string,
      unknown
    >;
    const result: Record<string, unknown> = {};
    for (const key of setFields) {
      const prop = selectedTool.inputSchema.properties[key];
      if (!prop) continue;
      const expectedType = getToolPropertyType(prop, rootSchema);
      const rawValue = sendEmptyFields.has(key)
        ? expectedType === "array"
          ? "[]"
          : expectedType === "object"
            ? "{}"
            : ""
        : toolArgs[key];
      result[key] = coerceExecutionArgByType(rawValue, expectedType);
    }
    return result;
  }, [selectedTool, toolArgs, setFields, sendEmptyFields]);

  return {
    toolArgs,
    setFields,
    sendEmptyFields,
    handleArgChange,
    handleToggleEmpty,
    payloadToSend,
    reset,
  };
}
