export const TICKET_CONTEXT_DRAWER_KEY = "ticket-context-drawer";
export const TICKET_VIEWS_MANAGE_DRAWER_KEY = "ticket-views-manage-drawer";

const listeners = new Set<() => void>();

export function parseTicketRailPanelOpen(stored: string | null): boolean {
  return stored !== "0";
}

export function parseTicketRailPanelOpenDefaultClosed(
  stored: string | null,
): boolean {
  return stored === "1";
}

export function subscribeTicketRailPanel(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function ticketRailPanelOpenSnapshot(storageKey: string): boolean {
  if (typeof sessionStorage === "undefined") {
    return true;
  }
  try {
    return parseTicketRailPanelOpen(sessionStorage.getItem(storageKey));
  } catch {
    return true;
  }
}

export function ticketRailPanelOpenServerSnapshot(): boolean {
  return true;
}

export function ticketRailPanelOpenSnapshotDefaultClosed(
  storageKey: string,
): boolean {
  if (typeof sessionStorage === "undefined") {
    return false;
  }
  try {
    return parseTicketRailPanelOpenDefaultClosed(
      sessionStorage.getItem(storageKey),
    );
  } catch {
    return false;
  }
}

export function ticketRailPanelOpenServerSnapshotDefaultClosed(): boolean {
  return false;
}

export function setTicketRailPanelOpen(storageKey: string, open: boolean): void {
  try {
    sessionStorage.setItem(storageKey, open ? "1" : "0");
  } catch {
    // Ignore quota / private-mode failures; in-memory listeners still fire.
  }
  for (const listener of listeners) {
    listener();
  }
}
