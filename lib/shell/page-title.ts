export type ShellPageTitle = {
  kicker?: string;
  pathname: string;
  title: string;
  titleId: string;
};

export type ResolvedShellPageTitle = {
  kicker?: string;
  title: string;
  titleId: string;
};

let registered: ShellPageTitle | null = null;
const listeners = new Set<() => void>();

export function subscribeRegisteredPageTitle(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function registeredPageTitleSnapshot(): ShellPageTitle | null {
  return registered;
}

export function registeredPageTitleServerSnapshot(): ShellPageTitle | null {
  return null;
}

export function registerPageTitle(next: ShellPageTitle | null): void {
  registered = next;
  for (const listener of listeners) {
    listener();
  }
}

export function pageTitleFromPath(pathname: string): {
  kicker: string;
  title: string;
} {
  const labels: Record<string, string> = {
    workspace: "Workspace",
    "support-desk": "Support Desk",
    assignment: "Assignment",
    handover: "Handover",
    "assigned-task": "Assigned Task",
    tickets: "Ticket Management",
    messages: "Messages",
    files: "Upload / Download",
    roster: "Roster",
    current: "Current Roster",
    overtime: "Overtime",
    history: pathname.startsWith("/leave")
      ? "Leave History"
      : pathname.startsWith("/attendance")
        ? "Attendance Record"
        : "Roster History",
    leave: "Leave",
    requests: "Requests",
    balances: "Balance + Holidays",
    team: "Team",
    profile: "Profile",
    "user-management": "User Management",
    attendance: "Attendance",
    analytics: "Analytics",
    clients: "Clients",
    payroll: "Payroll",
    sop: "SOP",
    notifications: "Notifications",
  };

  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) {
    return { kicker: "Workspace", title: "Support Desk" };
  }

  const parentKey = parts[0] ?? "workspace";
  const currentKey = parts[parts.length - 1] ?? parentKey;
  const parent = labels[parentKey] ?? titleCase(parentKey);
  const current =
    parts.length === 1
      ? parent
      : (labels[currentKey] ?? titleCase(currentKey.replaceAll("-", " ")));

  if (pathname.startsWith("/workspace/tickets/") && parts.length > 2) {
    return { kicker: "Workspace", title: "Ticket" };
  }
  if (pathname.startsWith("/team/profile/") && parts.length > 2) {
    return { kicker: "Team", title: "Profile" };
  }
  if (pathname === "/clients/new") {
    return { kicker: "Clients", title: "New client" };
  }
  if (pathname.startsWith("/clients/") && parts.length > 1) {
    return { kicker: "Clients", title: "Client" };
  }
  if (pathname === "/leave/requests") {
    return { kicker: "Leave", title: "Requests" };
  }
  if (pathname === "/attendance") {
    return { kicker: "Attendance", title: "Day board" };
  }

  return { kicker: parent, title: current };
}

export function resolveShellPageTitle(
  registeredTitle: ShellPageTitle | null,
  pathname: string,
): ResolvedShellPageTitle {
  if (registeredTitle && registeredTitle.pathname === pathname && registeredTitle.title.trim()) {
    return {
      kicker: registeredTitle.kicker,
      title: registeredTitle.title,
      titleId: registeredTitle.titleId || "page-title",
    };
  }
  const fromPath = pageTitleFromPath(pathname);
  return { ...fromPath, titleId: "page-title" };
}

export function shellPageTitleDisplay(title: {
  kicker?: string;
  title: string;
}): { kicker?: string; title: string } {
  if (
    title.kicker &&
    title.kicker.toLowerCase() !== title.title.toLowerCase()
  ) {
    return { kicker: title.kicker, title: title.title };
  }
  return { title: title.title };
}

export function isTicketDetailPath(pathname: string): boolean {
  return /^\/workspace\/tickets\/[^/]+\/?$/.test(pathname);
}

export function isTicketViewsPath(pathname: string): boolean {
  return pathname === "/workspace/tickets" || pathname === "/workspace/tickets/";
}

export function isAssignmentPath(pathname: string): boolean {
  return (
    pathname === "/workspace/assignment" || pathname === "/workspace/assignment/"
  );
}

export function isHandoverPath(pathname: string): boolean {
  return (
    pathname === "/workspace/handover" || pathname === "/workspace/handover/"
  );
}

function titleCase(value: string): string {
  return value
    .split(/[\s-]+/)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}
