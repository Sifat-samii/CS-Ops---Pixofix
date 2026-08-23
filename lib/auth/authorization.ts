export type AppRole = "ADMIN" | "CS_EXECUTIVE";

export type NavigationItem = {
  href: string;
  label: string;
  children?: readonly NavigationItem[];
};

export type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

const BOTH_ROLES: readonly AppRole[] = ["ADMIN", "CS_EXECUTIVE"];

const ROUTE_ROLES: Readonly<Record<string, readonly AppRole[]>> = {
  "/workspace/support-desk": BOTH_ROLES,
  "/workspace/messages": BOTH_ROLES,
  "/workspace/handover": BOTH_ROLES,
  "/workspace/tickets": BOTH_ROLES,
  "/workspace/files": BOTH_ROLES,
  "/workspace/templates": ["ADMIN"],
  "/workspace/assignment": ["ADMIN"],
  "/workspace/assigned-task": ["CS_EXECUTIVE"],
  "/team": ["ADMIN"],
  "/team/profile": ["ADMIN"],
  "/team/user-management": ["ADMIN"],
  "/employee": ["ADMIN"],
  "/analytics": ["ADMIN"],
  "/clients": BOTH_ROLES,
  "/clients/new": ["ADMIN"],
  "/notice": ["ADMIN"],
  "/notifications": BOTH_ROLES,
  "/admin/email-events": ["ADMIN"],
  "/profile": ["CS_EXECUTIVE"],
  "/sop": BOTH_ROLES,
};

const ADMIN_WORKSPACE: NavigationItem[] = [
  { href: "/workspace/support-desk", label: "Support Desk" },
  { href: "/workspace/messages", label: "Messages" },
  { href: "/workspace/handover", label: "Handover" },
  { href: "/workspace/assignment", label: "Assignment" },
  { href: "/workspace/tickets", label: "Ticket Management" },
  { href: "/workspace/files", label: "Upload/Download" },
];

const EXECUTIVE_WORKSPACE: NavigationItem[] = [
  { href: "/workspace/support-desk", label: "Support Desk" },
  { href: "/workspace/messages", label: "Messages" },
  { href: "/workspace/handover", label: "Handover" },
  { href: "/workspace/tickets", label: "Ticket Management" },
  { href: "/workspace/files", label: "Upload/Download" },
  { href: "/clients", label: "Clients" },
];

const ROSTER_NAV: NavigationItem = {
  href: "/roster/current",
  label: "Roster",
  children: [
    { href: "/roster/current", label: "Current Roster" },
    { href: "/roster/history", label: "Roster History" },
  ],
};

const ADMIN_ROSTER_NAV: NavigationItem = {
  href: "/roster/current",
  label: "Roster",
  children: [
    ...(ROSTER_NAV.children ?? []),
    { href: "/roster/overtime", label: "Overtime" },
  ],
};

const ADMIN_NAVIGATION: NavigationGroup[] = [
  {
    label: "Workspace",
    items: [...ADMIN_WORKSPACE],
  },
  {
    label: "Operations",
    items: [
      ADMIN_ROSTER_NAV,
      {
        href: "/leave/requests",
        label: "Leave",
        children: [
          { href: "/leave/requests", label: "Review Requests" },
          { href: "/leave/balances", label: "Balance + Holidays" },
          { href: "/leave/history", label: "History" },
        ],
      },
      {
        href: "/team/profile",
        label: "Team",
        children: [
          { href: "/team/profile", label: "Profile" },
          { href: "/team/user-management", label: "User Management" },
        ],
      },
      {
        href: "/attendance",
        label: "Attendance",
        children: [
          { href: "/attendance", label: "Day board" },
          { href: "/attendance/history", label: "Attendance History" },
        ],
      },
      { href: "/analytics", label: "Analytics" },
      { href: "/admin/email-events", label: "Email ingest" },
      { href: "/clients", label: "Clients" },
      { href: "/notifications", label: "Notifications" },
      { href: "/notice", label: "Notice" },
    ],
  },
];

const EXECUTIVE_NAVIGATION: NavigationGroup[] = [
  {
    label: "Workspace",
    items: [...EXECUTIVE_WORKSPACE],
  },
  {
    label: "My work",
    items: [
      ROSTER_NAV,
      {
        href: "/leave/requests",
        label: "Leave",
        children: [
          { href: "/leave/requests", label: "My requests" },
          { href: "/leave/balances", label: "Balance + Holidays" },
          { href: "/leave/history", label: "History" },
        ],
      },
      { href: "/notifications", label: "Notifications" },
      { href: "/profile", label: "Profile" },
    ],
  },
];

export function requiredRolesForPath(pathname: string): readonly AppRole[] {
  if (pathname === "/sop" || pathname.startsWith("/sop/")) {
    return BOTH_ROLES;
  }
  if (pathname.startsWith("/workspace/tickets/")) {
    return BOTH_ROLES;
  }
  if (pathname === "/team" || pathname.startsWith("/team/")) {
    return ["ADMIN"];
  }
  if (pathname === "/employee" || pathname.startsWith("/employee/")) {
    return ["ADMIN"];
  }
  if (pathname === "/roster/overtime" || pathname.startsWith("/roster/overtime/")) {
    return ["ADMIN"];
  }
  if (pathname === "/roster" || pathname.startsWith("/roster/")) {
    return BOTH_ROLES;
  }
  if (pathname === "/leave/history" || pathname.startsWith("/leave/history/")) {
    return BOTH_ROLES;
  }
  if (pathname === "/leave" || pathname.startsWith("/leave/")) {
    return BOTH_ROLES;
  }
  if (pathname === "/attendance" || pathname.startsWith("/attendance/")) {
    return ["ADMIN"];
  }
  if (pathname === "/clients/new" || pathname.startsWith("/clients/new/")) {
    return ["ADMIN"];
  }
  if (pathname === "/clients" || pathname.startsWith("/clients/")) {
    return BOTH_ROLES;
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return ["ADMIN"];
  }
  return ROUTE_ROLES[pathname] ?? [];
}

export function userCanAccessPath(role: AppRole, pathname: string): boolean {
  return requiredRolesForPath(pathname).includes(role);
}

export function navigationForRole(role: AppRole): NavigationGroup[] {
  return role === "ADMIN" ? ADMIN_NAVIGATION : EXECUTIVE_NAVIGATION;
}

export function postLoginPath(mustChangePassword: boolean): string {
  return mustChangePassword ? "/change-password" : "/workspace/support-desk";
}
