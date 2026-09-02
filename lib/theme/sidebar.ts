export const SIDEBAR_STORAGE_KEY = "tuuo-sidebar";

export type SidebarMode = "expanded" | "collapsed";

export function isSidebarMode(value: string | null | undefined): value is SidebarMode {
  return value === "expanded" || value === "collapsed";
}

export function readStoredSidebarMode(): SidebarMode {
  if (typeof window === "undefined") {
    return "expanded";
  }
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return isSidebarMode(stored) ? stored : "expanded";
  } catch {
    return "expanded";
  }
}

const modeListeners = new Set<() => void>();

export function applySidebarMode(mode: SidebarMode): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.dataset.sidebar = mode;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, mode);
  } catch {
    // Ignore quota / private-mode failures; the in-session attribute still applies.
  }
  for (const listener of modeListeners) {
    listener();
  }
}

/**
 * `SIDEBAR_BOOTSTRAP_SCRIPT` sets the document attribute before paint, so the
 * document is the source of truth and React subscribes to it rather than
 * copying the stored value into state after mount.
 */
export function subscribeSidebarMode(listener: () => void): () => void {
  modeListeners.add(listener);
  return () => {
    modeListeners.delete(listener);
  };
}

export function sidebarModeSnapshot(): SidebarMode {
  if (typeof document === "undefined") {
    return "expanded";
  }
  const applied = document.documentElement.dataset.sidebar;
  return isSidebarMode(applied) ? applied : readStoredSidebarMode();
}

export function serverSidebarModeSnapshot(): SidebarMode {
  return "expanded";
}

export function toggleSidebarMode(current: SidebarMode): SidebarMode {
  return current === "expanded" ? "collapsed" : "expanded";
}

export const SIDEBAR_HINT_GAP_PX = 10;
export const SIDEBAR_HINT_EDGE_MARGIN_PX = 16;

export function sidebarHintPosition(
  rect: {
    height: number;
    left: number;
    top: number;
    width: number;
  },
  viewport: { height: number } = { height: Number.POSITIVE_INFINITY },
): { left: number; top: number } {
  const centered = rect.top + rect.height / 2;
  const min = SIDEBAR_HINT_EDGE_MARGIN_PX;
  const max = viewport.height - SIDEBAR_HINT_EDGE_MARGIN_PX;
  return {
    left: Math.round(rect.left + rect.width + SIDEBAR_HINT_GAP_PX),
    top: Math.round(Math.min(Math.max(centered, min), max)),
  };
}

export const SIDEBAR_BOOTSTRAP_SCRIPT = `try{var s=localStorage.getItem(${JSON.stringify(SIDEBAR_STORAGE_KEY)});if(s==="collapsed"||s==="expanded")document.documentElement.dataset.sidebar=s;}catch(e){}`;
