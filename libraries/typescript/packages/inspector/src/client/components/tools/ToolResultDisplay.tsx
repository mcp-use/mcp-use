import { useTaskRuns } from "../tasks/TaskRuns";
import { Button } from "@/client/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/client/components/ui/select";
import {
  Check,
  Copy,
  History,
  Loader2,
  LockKeyhole,
  Maximize,
  Minimize,
  Play,
  Zap,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getViewResourceUri, isViewTool } from "@mcp-use/client/react";
import { McpAppsViewPanel } from "../mcp-apps/McpAppsViewPanel";
import { MCPAppsDebugControls } from "../MCPAppsDebugControls";
import { JSONDisplay } from "../shared/JSONDisplay";
import { NotFound } from "../ui/not-found";
import { WidgetWrapper } from "../ui/WidgetWrapper";

export interface ToolResult {
  taskId?: string;
  toolName: string;
  args: Record<string, unknown>;
  result: any;
  error?: string;
  authorizationRequired?: boolean;
  timestamp: number;
  duration?: number;
  // Tool metadata from definition (_meta field)
  toolMeta?: Record<string, any>;
}

type ViewMode =
  | "mcp-apps" // Component (MCP Apps)
  | "json"; // Raw JSON

interface ToolResultDisplayProps {
  results: ToolResult[];
  copiedResult: number | null;
  serverId: string;
  readResource: (uri: string) => Promise<any>;
  onCopy: (index: number, text: string) => void;
  onDelete: (index: number) => void;
  onFullscreen: (index: number) => void;
  onMaximize?: () => void;
  isMaximized?: boolean;
  onRerunTool?: () => void;
  onAuthenticateAndRerun?: (timestamp: number) => Promise<void> | void;
  pendingAuthorizationTimestamp?: number;
  isAuthenticating?: boolean;
  authorizationError?: string | null;
  onWidgetHeightChange?: (height: number | null) => void;
}

// Isolated component so 1s interval doesn't re-render parent (and thus widget iframe)
function RelativeTimeDisplay({ timestamp }: { timestamp: number }) {
  const [label, setLabel] = useState(() => getRelativeTime(timestamp));
  useEffect(() => {
    const update = () => setLabel(getRelativeTime(timestamp));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [timestamp]);
  return <span>{label}</span>;
}

// Helper function to format relative time
function getRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 10) return "now";
  if (seconds < 60) return `${seconds}s ago`;
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

/** Separate, so progress of any run does not rerender the result's widget. */
function ViewTaskButton({ taskId }: { taskId: string }) {
  const tasks = useTaskRuns();
  if (!tasks?.runs.some((run) => run.task?.taskId === taskId)) return null;
  return (
    <Button variant="outline" size="sm" onClick={() => tasks.open(taskId)}>
      View task
    </Button>
  );
}

// Helper function to extract error message from result with isError: true
function extractErrorMessage(result: {
  isError?: boolean;
  error?: string;
  content?: unknown;
}): string | null {
  if (!result?.isError) {
    return null;
  }

  const content = result.content;
  if (Array.isArray(content)) {
    const textContents = content
      .filter((item: any) => item.type === "text")
      .map((item: any) => item.text)
      .filter(Boolean);

    if (textContents.length > 0) {
      return textContents.join("\n");
    }
  }

  return "An error occurred";
}

// Helper function to check if a string is valid JSON
function isValidJSON(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}

// Component to render formatted content
function FormattedContentDisplay({ content }: { content: any[] }) {
  const [formattedIndices, setFormattedIndices] = useState<Set<number>>(
    new Set()
  );

  const toggleFormat = useCallback((idx: number) => {
    setFormattedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  }, []);

  if (!Array.isArray(content) || content.length === 0) {
    return (
      <div className="text-sm text-gray-500 dark:text-gray-400">No content</div>
    );
  }

  return (
    <div className="space-y-4">
      {content.map((item: any, idx: number) => {
        // Handle text content
        if (item.type === "text") {
          const text = item.text || "";
          const isFormatted = formattedIndices.has(idx);
          const canFormat = isValidJSON(text);
          const parsed = canFormat
            ? (() => {
                try {
                  return JSON.parse(text);
                } catch {
                  return null;
                }
              })()
            : null;

          return (
            <div key={idx} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Text Content{isFormatted ? " (formatted)" : ""}
                </div>
                {canFormat && (
                  <button
                    type="button"
                    onClick={() => toggleFormat(idx)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    data-testid={`tool-result-format-toggle-${idx}`}
                  >
                    {isFormatted ? "Show as text" : "Try to format"}
                  </button>
                )}
              </div>
              {isFormatted && parsed !== null ? (
                <JSONDisplay data={parsed} filename={`content-${idx}.json`} />
              ) : (
                <div
                  className="bg-gray-50 dark:bg-zinc-900 rounded-lg p-3 font-mono text-sm whitespace-pre-wrap break-words"
                  data-testid="tool-execution-results-text-content"
                >
                  {text}
                </div>
              )}
            </div>
          );
        }

        // Handle image content
        if (item.type === "image") {
          return (
            <div key={idx} className="space-y-2">
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Image Content
              </div>
              <div className="bg-gray-50 dark:bg-zinc-900 rounded-lg p-3">
                <img
                  src={`data:${item.mimeType || "image/png"};base64,${item.data}`}
                  alt="Result"
                  className="max-w-full rounded"
                  data-testid="tool-execution-results-image-content"
                />
                {item.annotations && (
                  <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    <JSONDisplay
                      data={item.annotations}
                      filename={`image-annotations-${idx}.json`}
                      data-testid="tool-execution-results-image-annotations"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        }

        // Handle audio content
        if (item.type === "audio") {
          return (
            <div key={idx} className="space-y-2">
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Audio Content
              </div>
              <div className="bg-gray-50 dark:bg-zinc-900 rounded-lg p-3">
                <audio
                  controls
                  src={`data:${item.mimeType || "audio/wav"};base64,${item.data}`}
                  className="w-full"
                  data-testid="tool-execution-results-audio-content"
                />
                {item.annotations && (
                  <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    <JSONDisplay
                      data={item.annotations}
                      filename={`audio-annotations-${idx}.json`}
                      data-testid="tool-execution-results-audio-annotations"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        }

        // Handle resource links
        if (item.type === "resource_link") {
          return (
            <div key={idx} className="space-y-2">
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Resource Link
              </div>
              <div className="bg-gray-50 dark:bg-zinc-900 rounded-lg p-3 space-y-2">
                <div className="font-mono text-sm break-all">
                  <span className="text-gray-600 dark:text-gray-400">URI:</span>{" "}
                  {item.uri}
                </div>
                {item.name && (
                  <div className="text-sm">
                    <span className="text-gray-600 dark:text-gray-400">
                      Name:
                    </span>{" "}
                    {item.name}
                  </div>
                )}
                {item.description && (
                  <div className="text-sm">
                    <span className="text-gray-600 dark:text-gray-400">
                      Description:
                    </span>{" "}
                    {item.description}
                  </div>
                )}
                {item.mimeType && (
                  <div className="text-sm">
                    <span className="text-gray-600 dark:text-gray-400">
                      MIME Type:
                    </span>{" "}
                    {item.mimeType}
                  </div>
                )}
                {item.annotations && (
                  <div className="mt-2">
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                      Annotations:
                    </div>
                    <JSONDisplay
                      data={item.annotations}
                      filename={`resource-link-annotations-${idx}.json`}
                      data-testid="tool-execution-results-resource-link-annotations"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        }

        // Handle embedded resources
        if (item.type === "resource") {
          const resource = item.resource || {};
          return (
            <div key={idx} className="space-y-2">
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Embedded Resource
              </div>
              <div className="bg-gray-50 dark:bg-zinc-900 rounded-lg p-3 space-y-2">
                <div
                  className="font-mono text-sm break-all"
                  data-testid="tool-execution-results-resource-uri"
                >
                  <span className="text-gray-600 dark:text-gray-400">URI:</span>{" "}
                  {resource.uri}
                </div>
                {resource.mimeType && (
                  <div className="text-sm">
                    <span
                      className="text-gray-600 dark:text-gray-400"
                      data-testid="tool-execution-results-mime-type"
                    >
                      MIME Type:
                    </span>{" "}
                    {resource.mimeType}
                  </div>
                )}
                {resource.text && (
                  <div data-testid="tool-execution-results-resource-text-content">
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                      Content:
                    </div>
                    <div className="bg-white dark:bg-black rounded p-2 font-mono text-sm whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
                      {resource.text}
                    </div>
                  </div>
                )}
                {resource.blob && (
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    [Binary content: {resource.blob.length || 0} bytes]
                  </div>
                )}
                {resource.annotations && (
                  <div className="mt-2">
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                      Annotations:
                    </div>
                    <JSONDisplay
                      data={resource.annotations}
                      filename={`resource-annotations-${idx}.json`}
                      data-testid="tool-execution-results-resource-annotations"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        }

        // Unknown content type - show as JSON
        return (
          <div key={idx} className="space-y-2">
            <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Unknown Content Type: {item.type || "N/A"}
            </div>
            <JSONDisplay
              data={item}
              filename={`content-${idx}.json`}
              data-testid="tool-execution-results-unknown-content"
            />
          </div>
        );
      })}
    </div>
  );
}

export function ToolResultDisplay({
  results,
  copiedResult,
  serverId,
  readResource,
  onCopy,
  onMaximize,
  isMaximized = false,
  onRerunTool,
  onAuthenticateAndRerun,
  pendingAuthorizationTimestamp,
  isAuthenticating = false,
  authorizationError,
  onWidgetHeightChange,
}: ToolResultDisplayProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [formattedMode, setFormattedMode] = useState(true); // true = formatted, false = raw
  const [viewMode, setViewMode] = useState<ViewMode>("json");
  const [mcpAppsDisplayMode, setMcpAppsDisplayMode] = useState<
    "inline" | "pip" | "fullscreen"
  >("inline");
  const [activeProps, setActiveProps] = useState<Record<string, string> | null>(
    null
  );

  // Get the most recent result to determine which tool we're viewing
  const currentResult = results[0];

  // Filter results to only show those from the same tool
  const toolResults = currentResult
    ? results.filter((r) => r.toolName === currentResult.toolName)
    : [];

  // Use the filtered results
  const result = toolResults[selectedIndex] || toolResults[0];

  // Find the original index in the results array for the current result
  const originalResultIndex = results.findIndex((r) => r === result);

  // Copyable content: error message when present, otherwise pretty-printed result
  const errorMessageForCopy = result
    ? result.error || extractErrorMessage(result.result)
    : null;
  const copyableText =
    errorMessageForCopy != null
      ? errorMessageForCopy
      : result != null
        ? JSON.stringify(result.result, null, 2)
        : "";

  // Reset to first result when filtered results change
  useEffect(() => {
    if (toolResults.length > 0 && selectedIndex >= toolResults.length) {
      setSelectedIndex(0);
    }
  }, [toolResults.length, selectedIndex]);

  // Memoize result.args and result.result to prevent unnecessary re-renders
  // in MCPAppsRenderer when only relativeTime changes
  // Use stable identifiers (timestamp, selectedIndex) instead of the objects themselves
  const memoizedArgs = useMemo(
    () => result?.args,
    [result?.timestamp, selectedIndex]
  );
  // Include duration in dependencies to detect when result is updated
  // (timestamp stays same, but duration changes from 0 to actual value when tool completes)
  const memoizedResult = useMemo(
    () => result?.result,
    [result?.timestamp, result?.duration, selectedIndex]
  );

  // Memoize readResource to ensure stable reference
  const memoizedReadResource = useCallback(
    (uri: string) => readResource(uri),
    [readResource]
  );

  // Detect widget protocol (MCP Apps only)
  // IMPORTANT: These hooks must be called before any early returns
  const widgetProtocol = useMemo(
    () => (result ? (isViewTool(result.toolMeta) ? "mcp-apps" : null) : null),
    [result]
  );

  // Check for MCP Apps (SEP-1865) - BEFORE early return
  const mcpAppsResourceUri = useMemo(() => {
    if (!result?.toolMeta) return null;
    return getViewResourceUri(result.toolMeta);
  }, [result?.toolMeta]);

  const hasMcpAppsResource = useMemo(
    () => widgetProtocol === "mcp-apps" && !!mcpAppsResourceUri,
    [widgetProtocol, mcpAppsResourceUri]
  );

  useEffect(() => {
    setViewMode(hasMcpAppsResource ? "mcp-apps" : "json");
  }, [currentResult?.toolName, hasMcpAppsResource]);

  // Check if result contains content - BEFORE early return
  const content = useMemo(() => result?.result?.content || [], [result]);

  const activeUri = useMemo(
    () => mcpAppsResourceUri || null,
    [mcpAppsResourceUri]
  );

  // Check if result has content or structuredContent (for formatted/raw toggle)
  const hasContentOrStructured = useMemo(
    () =>
      !!((content && content.length > 0) || result?.result?.structuredContent),
    [content, result]
  );

  const isNonUIResult = useMemo(
    () => !hasMcpAppsResource && hasContentOrStructured,
    [hasMcpAppsResource, hasContentOrStructured]
  );

  // Build available view options based on detected protocols - BEFORE early return
  const availableViews = useMemo(() => {
    const views: Array<{ mode: ViewMode; label: string }> = [];

    // Check for MCP Apps (SEP-1865) - Add first as default
    if (hasMcpAppsResource && mcpAppsResourceUri) {
      views.push({ mode: "mcp-apps", label: "Component (MCP Apps)" });
    }

    // Always show Raw JSON
    views.push({ mode: "json", label: "Raw JSON" });

    return views;
  }, [hasMcpAppsResource, mcpAppsResourceUri]);

  // Initialize view mode when result changes or available views change - BEFORE early return
  useEffect(() => {
    if (availableViews.length === 0) return;

    if (!availableViews.some((view) => view.mode === viewMode)) {
      setViewMode(hasMcpAppsResource ? "mcp-apps" : "json");
    }
  }, [availableViews, hasMcpAppsResource, viewMode]);

  useEffect(() => {
    if (!onWidgetHeightChange) return;
    if (
      results.length === 0 ||
      viewMode !== "mcp-apps" ||
      mcpAppsDisplayMode !== "inline" ||
      !hasMcpAppsResource
    ) {
      onWidgetHeightChange(null);
    }
  }, [
    onWidgetHeightChange,
    results.length,
    viewMode,
    mcpAppsDisplayMode,
    hasMcpAppsResource,
  ]);

  // Early return AFTER all hooks are called
  if (results.length === 0) {
    return (
      <div className="flex flex-col h-full bg-white dark:bg-black">
        <div className="flex-1 overflow-y-auto h-full">
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <NotFound vertical noBorder message="No Results yet" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col h-full bg-white dark:bg-black">
      <div className="flex-1 overflow-y-auto h-full">
        <div className="space-y-0 flex flex-col flex-1 min-h-full">
          <div
            className={`sticky top-0 z-40 flex items-center gap-2 px-4 pt-2 backdrop-blur-xs bg-white/50 dark:bg-black/50 ${
              hasMcpAppsResource || isNonUIResult
                ? "border-b border-gray-200 dark:border-zinc-600 pb-2"
                : ""
            }`}
          >
            <h3 className="text-sm font-medium hidden sm:block">Response</h3>

            {result.taskId && <ViewTaskButton taskId={result.taskId} />}
            {result.duration !== undefined && (
              <div className="hidden sm:flex items-center gap-1">
                <Zap className="h-3 w-3 text-gray-400" />
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {result.duration}ms
                </span>
              </div>
            )}

            {/* Unified header for MCP Apps widgets */}
            {hasMcpAppsResource && (
              <div className="flex items-center gap-4 sm:ml-4">
                {/* Dynamic view mode buttons */}
                <div className="flex items-center gap-2">
                  {availableViews.map((view, index) => (
                    <React.Fragment key={view.mode}>
                      {index > 0 && (
                        <span className="text-xs text-zinc-400">|</span>
                      )}
                      <button
                        data-testid={`tool-result-view-${view.mode}`}
                        onClick={() => setViewMode(view.mode)}
                        className={`text-xs font-medium ${
                          viewMode === view.mode
                            ? "text-black dark:text-white"
                            : "text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        {view.label}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}

            {isNonUIResult && (
              <div className="flex items-center gap-2 sm:ml-4">
                <button
                  onClick={() => setFormattedMode(true)}
                  className={`text-xs font-medium ${
                    formattedMode
                      ? "text-black dark:text-white"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  Formatted
                </button>
                <span className="text-xs text-zinc-400">|</span>
                <button
                  onClick={() => setFormattedMode(false)}
                  className={`text-xs font-medium ${
                    !formattedMode
                      ? "text-black dark:text-white"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  Raw
                </button>
              </div>
            )}

            <div className="ml-auto flex items-center gap-1">
              {isMaximized && onRerunTool && (
                <Button
                  data-testid="tool-result-rerun"
                  variant="ghost"
                  size="sm"
                  onClick={onRerunTool}
                  title="Re-run with same arguments"
                >
                  <Play className="h-4 w-4" />
                  <span className="hidden sm:inline ml-1">Re-run</span>
                </Button>
              )}
              {hasMcpAppsResource && onMaximize && (
                <Button
                  data-testid="tool-result-maximize"
                  variant="ghost"
                  size="sm"
                  onClick={onMaximize}
                  title={isMaximized ? "Restore" : "Maximize"}
                >
                  {isMaximized ? (
                    <Minimize className="h-4 w-4" />
                  ) : (
                    <Maximize className="h-4 w-4" />
                  )}
                </Button>
              )}

              {/* Version dropdown */}
              {toolResults.length > 1 && (
                <Select
                  value={selectedIndex.toString()}
                  onValueChange={(value) => setSelectedIndex(parseInt(value))}
                >
                  <SelectTrigger
                    className="w-[140px] h-8 text-xs"
                    leading={
                      <div className="flex items-center gap-1">
                        <History className="h-3 w-3" />
                        <RelativeTimeDisplay timestamp={result.timestamp} />
                      </div>
                    }
                  />
                  <SelectContent>
                    {toolResults.map((r, idx) => (
                      <SelectItem key={idx} value={idx.toString()}>
                        <div className="flex items-center gap-2">
                          <History className="h-3 w-3" />
                          <span>{getRelativeTime(r.timestamp)}</span>
                          <span className="text-xs text-muted-foreground">
                            ({new Date(r.timestamp).toLocaleTimeString()})
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Button
                data-testid={`tool-result-copy-${originalResultIndex}`}
                variant="ghost"
                size="sm"
                onClick={() => onCopy(originalResultIndex, copyableText)}
              >
                {copiedResult === originalResultIndex ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {(() => {
            if (result.authorizationRequired) {
              const canAuthenticateAndRerun =
                Boolean(onAuthenticateAndRerun) &&
                result.timestamp === pendingAuthorizationTimestamp;
              return (
                <div
                  role="alert"
                  data-testid="tool-result-auth-required"
                  className="mx-4 mt-4 flex flex-col gap-3 rounded-md border border-amber-300/60 bg-amber-50 p-3 text-amber-950 sm:flex-row sm:items-start dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100"
                >
                  <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">Authentication required</p>
                    <p className="mt-0.5 text-sm opacity-90">
                      Authenticate to use this tool. The Inspector will rerun it
                      automatically after authorization.
                    </p>
                    {canAuthenticateAndRerun && authorizationError && (
                      <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                        {authorizationError}
                      </p>
                    )}
                  </div>
                  <Button
                    data-testid="tool-result-authenticate-rerun"
                    size="sm"
                    onClick={() =>
                      void onAuthenticateAndRerun?.(result.timestamp)
                    }
                    disabled={!canAuthenticateAndRerun || isAuthenticating}
                    className="bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-600 dark:bg-amber-500 dark:text-amber-950 dark:hover:bg-amber-400"
                  >
                    {canAuthenticateAndRerun && isAuthenticating ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <LockKeyhole className="size-3.5" aria-hidden />
                    )}
                    {canAuthenticateAndRerun && isAuthenticating
                      ? "Authenticating…"
                      : "Authenticate and rerun"}
                  </Button>
                </div>
              );
            }

            // Check for error in result.error or result.result.isError
            const errorMessage =
              result.error || extractErrorMessage(result.result);

            if (errorMessage) {
              return (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-3 mx-4 mt-4">
                  <p className="text-red-800 dark:text-red-300 font-medium">
                    Error:
                  </p>
                  <p className="text-red-700 dark:text-red-400 text-sm">
                    {errorMessage}
                  </p>
                </div>
              );
            }

            // Render based on selected view mode
            const widgetContent = (() => {
              switch (viewMode) {
                case "mcp-apps": {
                  // MCP Apps (SEP-1865) Component view
                  if (!hasMcpAppsResource || !mcpAppsResourceUri) {
                    return (
                      <div className="px-4 pt-4">
                        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-3">
                          <p className="text-sm text-red-600 dark:text-red-400">
                            MCP Apps resource not available
                          </p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <WidgetWrapper className="relative flex flex-1 w-full min-h-[240px] items-stretch">
                      <div className="absolute top-2 right-2 z-30 flex items-center gap-2">
                        <MCPAppsDebugControls
                          toolCallId={`tool-${result.timestamp}`}
                          displayMode={mcpAppsDisplayMode}
                          onDisplayModeChange={setMcpAppsDisplayMode}
                          propsContext="tool"
                          resourceUri={mcpAppsResourceUri}
                          toolInput={result.args}
                          resourceAnnotations={result.toolMeta}
                          llmConfig={null}
                          resource={null}
                          onPropsChange={setActiveProps}
                        />
                      </div>

                      <div className="flex min-h-0 flex-1 flex-col pt-11">
                        <McpAppsViewPanel
                          key={`mcp-apps-${result.timestamp}`}
                          serverId={serverId}
                          viewId={`tool-${result.timestamp}`}
                          toolName={result.toolName}
                          toolInput={memoizedArgs}
                          toolOutput={memoizedResult}
                          toolMetadata={result.toolMeta}
                          resourceUri={mcpAppsResourceUri}
                          readResource={memoizedReadResource}
                          customProps={activeProps || undefined}
                          displayMode={mcpAppsDisplayMode}
                          onDisplayModeChange={setMcpAppsDisplayMode}
                          onWidgetHeightChange={
                            onWidgetHeightChange
                              ? (height) => onWidgetHeightChange(height)
                              : undefined
                          }
                          noWrapper
                        />
                      </div>
                    </WidgetWrapper>
                  );
                }

                case "json": {
                  // Raw JSON view (or formatted for non-UI results)
                  // For non-UI results, check if we should show formatted content
                  if (isNonUIResult && formattedMode) {
                    const structuredContent = result.result?.structuredContent;

                    return (
                      <div
                        className="px-4 pt-4 space-y-4"
                        data-testid="tool-execution-results-content"
                      >
                        {structuredContent && (
                          <div
                            className="space-y-2"
                            data-testid="tool-execution-results-structured-content"
                          >
                            <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                              Structured Content
                            </div>
                            <JSONDisplay
                              data={structuredContent}
                              filename={`structured-content-${result.toolName}-${Date.now()}.json`}
                            />
                          </div>
                        )}

                        {content && content.length > 0 && (
                          <FormattedContentDisplay content={content} />
                        )}

                        {!structuredContent &&
                          (!content || content.length === 0) && (
                            <div
                              className="text-sm text-gray-500 dark:text-gray-400"
                              data-testid="tool-execution-results-no-content"
                            >
                              No content to display
                            </div>
                          )}
                      </div>
                    );
                  }

                  // Raw JSON mode
                  return (
                    <div className="px-4 pt-4">
                      <JSONDisplay
                        data={result.result}
                        filename={`tool-result-${result.toolName}-${Date.now()}.json`}
                      />
                    </div>
                  );
                }

                default:
                  return null;
              }
            })();

            return widgetContent;
          })()}
        </div>
      </div>

      {activeUri && viewMode === "mcp-apps" && (
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
          <span className="text-[11px] bg-gray-200 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 px-3 py-0.5 rounded-t-xl font-mono max-w-[320px] truncate block">
            {activeUri}
          </span>
        </div>
      )}
    </div>
  );
}
