import {
  parseTicketWorkspaceTabs,
  upsertTicketWorkspaceTab,
  type TicketWorkspaceTab,
} from "./ticket-session-tabs";

export const TICKET_SESSION_TABS_KEY = "tuuo.ticket-tabs.v3";
export const TICKET_SESSION_TABS_EVENT = "tuuo-ticket-tabs";

export type TicketTabStore = {
  read(): TicketWorkspaceTab[];
  write(tabs: readonly TicketWorkspaceTab[]): void;
  subscribe(onChange: () => void): () => void;
  snapshot(): string;
  serverSnapshot(): string;
};

export type TicketHeaderTabStore = {
  get(): TicketWorkspaceTab | null;
  set(tab: TicketWorkspaceTab | null): void;
  subscribe(listener: () => void): () => void;
  snapshot(): TicketWorkspaceTab | null;
  serverSnapshot(): TicketWorkspaceTab | null;
};

export function createMemoryTicketTabStore(
  initial: readonly TicketWorkspaceTab[] = [],
): TicketTabStore {
  let tabs = [...initial];
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    read() {
      return tabs;
    },
    write(next) {
      tabs = [...next];
      notify();
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    snapshot() {
      return JSON.stringify(tabs);
    },
    serverSnapshot() {
      return "[]";
    },
  };
}

export function createSessionStorageTicketTabStore(): TicketTabStore {
  return {
    read() {
      if (typeof window === "undefined") {
        return [];
      }
      try {
        const raw = window.sessionStorage.getItem(TICKET_SESSION_TABS_KEY);
        if (!raw) {
          return [];
        }
        return parseTicketWorkspaceTabs(JSON.parse(raw));
      } catch {
        return [];
      }
    },
    write(tabs) {
      window.sessionStorage.setItem(
        TICKET_SESSION_TABS_KEY,
        JSON.stringify(tabs),
      );
      window.dispatchEvent(new Event(TICKET_SESSION_TABS_EVENT));
    },
    subscribe(onChange) {
      window.addEventListener(TICKET_SESSION_TABS_EVENT, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(TICKET_SESSION_TABS_EVENT, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    snapshot() {
      try {
        return window.sessionStorage.getItem(TICKET_SESSION_TABS_KEY) ?? "[]";
      } catch {
        return "[]";
      }
    },
    serverSnapshot() {
      return "[]";
    },
  };
}

export function createMemoryHeaderTabStore(): TicketHeaderTabStore {
  let headerTab: TicketWorkspaceTab | null = null;
  const listeners = new Set<() => void>();
  return {
    get() {
      return headerTab;
    },
    set(next) {
      headerTab = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot() {
      return headerTab;
    },
    serverSnapshot() {
      return null;
    },
  };
}

function defaultTicketTabStore(): TicketTabStore {
  if (typeof window === "undefined") {
    return createMemoryTicketTabStore();
  }
  return createSessionStorageTicketTabStore();
}

const ticketTabStore = defaultTicketTabStore();
const headerTabStore = createMemoryHeaderTabStore();

export function readTicketWorkspaceTabs(): TicketWorkspaceTab[] {
  return ticketTabStore.read();
}

export function writeTicketWorkspaceTabs(tabs: readonly TicketWorkspaceTab[]) {
  ticketTabStore.write(tabs);
}

export function subscribeTicketWorkspaceTabs(onChange: () => void): () => void {
  return ticketTabStore.subscribe(onChange);
}

export function getTicketWorkspaceTabsSnapshot(): string {
  return ticketTabStore.snapshot();
}

export function getTicketWorkspaceTabsServerSnapshot(): string {
  return ticketTabStore.serverSnapshot();
}

export function rememberTicketTab(tab: TicketWorkspaceTab) {
  if (typeof window === "undefined") {
    return;
  }
  ticketTabStore.write(
    upsertTicketWorkspaceTab(ticketTabStore.read(), tab),
  );
}

export function subscribeTicketHeaderTab(listener: () => void): () => void {
  return headerTabStore.subscribe(listener);
}

export function ticketHeaderTabSnapshot(): TicketWorkspaceTab | null {
  return headerTabStore.snapshot();
}

export function ticketHeaderTabServerSnapshot(): TicketWorkspaceTab | null {
  return headerTabStore.serverSnapshot();
}

export function registerTicketHeaderTab(next: TicketWorkspaceTab | null): void {
  headerTabStore.set(next);
}
