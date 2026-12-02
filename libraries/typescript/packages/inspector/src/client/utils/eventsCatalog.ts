import type { McpServer } from "@mcp-use/client/react";
import {
  getEventsCatalog,
  type EventInfo,
  type EventsRequester,
} from "@mcp-use/client/events";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { supportsEvents } from "./eventsProtocol";

/** A server's events catalog, as the Events tab shows it. */
export interface EventsCatalogState {
  events: EventInfo[];
  /** The server accepts anonymous webhook subscriptions (`mcp-use dev`). */
  insecure: boolean;
  /** `events/list` has answered at least once for this connection. */
  loaded: boolean;
  isRefreshing: boolean;
  error: string | null;
}

const EMPTY: EventsCatalogState = {
  events: [],
  insecure: false,
  loaded: false,
  isRefreshing: false,
  error: null,
};

// Kept outside React, like the tools list the connection keeps, so the
// catalog survives the Events tab mounting and remounting and is ready
// before the tab is first opened.
const catalogs = new Map<string, EventsCatalogState>();
const listeners = new Set<() => void>();
const pending = new Map<string, Promise<void>>();

function set(id: string, patch: Partial<EventsCatalogState>): void {
  catalogs.set(id, { ...(catalogs.get(id) ?? EMPTY), ...patch });
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The session the events requests go through, once the server is ready. */
export function eventsSessionOf(
  server: McpServer | undefined
): EventsRequester | undefined {
  const client = server?.client;
  const name = client?.activeSessions[0];
  const session = name ? client?.getSession(name) : null;
  return session ?? undefined;
}

function refresh(server: McpServer): Promise<void> {
  const id = server.id;
  const running = pending.get(id);
  if (running) return running;
  const session = eventsSessionOf(server);
  if (!session) return Promise.resolve();
  set(id, { isRefreshing: true });
  const run = getEventsCatalog(session)
    .then(({ events, insecure }) =>
      set(id, { events, insecure, loaded: true, error: null })
    )
    .catch((e: unknown) =>
      set(id, { loaded: true, error: (e as Error)?.message ?? String(e) })
    )
    .finally(() => {
      pending.delete(id);
      set(id, { isRefreshing: false });
    });
  pending.set(id, run);
  return run;
}

/** Id of the newest `notifications/events/list_changed` (newest first). */
function lastListChanged(server: McpServer | undefined): string | null {
  const note = server?.notifications?.find(
    (n) => n.method === "notifications/events/list_changed"
  );
  return note?.id ?? null;
}

// What each server's catalog was last fetched for, so remounting the tab
// reuses it instead of asking again.
const fetchedFor = new Map<
  string,
  { session: EventsRequester; change: string | null }
>();

/**
 * A server's events catalog. Fetches `events/list` once the connection is
 * ready (the layout calls this on connect, so the Events tab opens with it),
 * and again on `notifications/events/list_changed` or `refresh()`.
 */
export function useEventsCatalog(server: McpServer | undefined): {
  catalog: EventsCatalogState;
  refresh: () => Promise<void>;
} {
  const id = server?.id;
  const catalog = useSyncExternalStore(
    subscribe,
    () => (id ? (catalogs.get(id) ?? EMPTY) : EMPTY),
    () => EMPTY
  );
  const ready = server?.state === "ready" && supportsEvents(server);
  const session = ready ? eventsSessionOf(server) : undefined;
  const change = lastListChanged(server);

  useEffect(() => {
    if (!server || !id || !session) return;
    const last = fetchedFor.get(id);
    if (last?.session === session && last.change === change) return;
    fetchedFor.set(id, { session, change });
    void refresh(server);
    // Refetch only for a new session or a new list_changed notification.
  }, [id, session, change]);

  const refreshNow = useCallback(
    () => (server ? refresh(server) : Promise.resolve()),
    [server]
  );
  return { catalog, refresh: refreshNow };
}
