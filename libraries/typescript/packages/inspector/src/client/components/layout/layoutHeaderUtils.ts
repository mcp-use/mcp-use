import type { McpServer } from "@mcp-use/client/react";
import type { TabType } from "@/client/context/InspectorContext";
import { isInspectorSamplingAvailable } from "@/client/utils/samplingProtocol";
import { supportsTasks } from "../tasks/TaskRuns";
import { supportsEvents } from "@/client/utils/eventsProtocol";
export { isMcpUseTunnelUrl } from "@/client/utils/servers";

export function tunnelOriginFromMcpUrl(mcpUrl: string | null): string | null {
  if (!mcpUrl) return null;
  try {
    const u = new URL(mcpUrl);
    if (u.protocol === "https:") {
      return u.origin;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function getTabCount(tabId: string, server: McpServer): number {
  if (tabId === "tools") {
    return server.tools.length;
  } else if (tabId === "prompts") {
    return server.prompts.length;
  } else if (tabId === "resources") {
    return server.resources.length;
  } else if (tabId === "skills") {
    return server.skills?.length ?? 0;
  } else if (tabId === "sampling") {
    return server.pendingSamplingRequests?.length || 0;
  } else if (tabId === "elicitation") {
    return server.pendingElicitationRequests?.length || 0;
  } else if (tabId === "notifications") {
    return server.unreadNotificationCount;
  }
  return 0;
}

export function supportsSkills(server: McpServer): boolean {
  return server.extensions?.["io.modelcontextprotocol/skills"] !== undefined;
}

export const SKILLS_UNSUPPORTED_MESSAGE =
  "This server does not advertise the Skills over MCP extension.";
export const SKILLS_EMPTY_CATALOG_MESSAGE =
  "This server advertises Skills over MCP, but returned an empty catalog.";

type SkillsState = "unsupported" | "empty" | "available";

/**
 * An advertised empty catalog is unavailable until the server supplies skills.
 * A populated catalog is authoritative even if the extension capability was
 * negotiated before a dev-server HMR reload added a skills directory.
 */
export function getSkillsState(server: McpServer): SkillsState {
  if ((server.skills?.length ?? 0) > 0) return "available";
  if (!supportsSkills(server)) return "unsupported";
  return "empty";
}

/** Include the advertised-empty status in an otherwise icon-only tab label. */
export function getSkillsAccessibleLabel(
  label: string,
  state: SkillsState
): string {
  return state === "empty" ? `${label}: advertised but empty` : label;
}

/** Whether a tab can be selected for the current server. */
export function isTabUsable(tabId: TabType, server: McpServer): boolean {
  if (tabId === "skills") return getSkillsState(server) === "available";
  if (tabId === "sampling") return isInspectorSamplingAvailable(server);
  if (tabId === "tasks") return supportsTasks(server);
  if (tabId === "events") return supportsEvents(server);
  return true;
}

/**
 * Pick a usable destination when Skills is unavailable.
 *
 * Without an embedded visibility allowlist, Tools remains the default. When an
 * allowlist is present, preserve its order and never redirect to a hidden tab.
 */
export function getSkillsFallbackTab(
  server: McpServer,
  visibleTabs?: TabType[]
): TabType | null {
  if (server.state !== "ready" || getSkillsState(server) === "available") {
    return null;
  }
  return firstUsableTab(server, visibleTabs);
}

/**
 * Pick where a Tasks URL should land when the ready server does not support
 * tasks or the embedded visibility allowlist hides the tab.
 */
export function getTasksFallbackTab(
  server: McpServer,
  visibleTabs?: TabType[]
): TabType | null {
  const isVisible = visibleTabs?.includes("tasks") ?? true;
  if (server.state !== "ready" || (isVisible && supportsTasks(server))) {
    return null;
  }
  return firstUsableTab(server, visibleTabs);
}

function firstUsableTab(
  server: McpServer,
  visibleTabs: TabType[] = ["tools"]
): TabType | null {
  return visibleTabs.find((tabId) => isTabUsable(tabId, server)) ?? null;
}

export function shouldShowDot(
  tabId: string,
  count: number,
  collapsed: boolean
): boolean {
  const dotTabs = ["tasks", "sampling", "elicitation", "notifications"];
  return collapsed && count > 0 && dotTabs.includes(tabId);
}
