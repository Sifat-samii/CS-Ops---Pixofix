"use client";

import {
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  Clock3,
  FileUp,
  FolderUp,
  History,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageSquare,
  Palmtree,
  Shield,
  Ticket,
  Timer,
  UserPlus,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";

import type { AuthenticatedUser } from "../../lib/auth/guards";
import {
  navigationForRole,
  type NavigationItem,
} from "../../lib/auth/authorization";
import type { AvailabilityStatus } from "../../lib/availability/domain/status";
import { HeaderIdentity } from "./header-identity";
import type { ClockMenuState } from "../../lib/attendance/server/attendance-service";
import type { ClientTimeZoneSource } from "../../lib/clients/domain/time-zones";
import { AccountMenu } from "./account-menu";
import { BrandLogo } from "./brand-logo";
import { ClientTimeZones } from "./client-time-zones";
import { GlobalSearch } from "./global-search";
import { MessagesUnreadBadge } from "./messages-unread-badge";
import { NotificationsBell } from "./notifications-bell";

const NAV_ICONS: Record<string, LucideIcon> = {
  "/workspace/support-desk": LayoutDashboard,
  "/workspace/messages": MessageSquare,
  "/workspace/assignment": UserPlus,
  "/workspace/assigned-task": ListChecks,
  "/workspace/tickets": Ticket,
  "/workspace/files": FolderUp,
  "/roster/current": CalendarDays,
  "/roster/history": History,
  "/roster/overtime": Timer,
  "/leave/requests": Palmtree,
  "/leave/balances": Wallet,
  "/team/profile": Users,
  "/team/user-management": Shield,
  "/attendance": Clock3,
  "/attendance/history": CalendarClock,
  "/analytics": BarChart3,
  "/clients": Building2,
  "/payroll": Wallet,
  "/notifications": Bell,
  "/profile": Users,
};

export function AppShell({
  availabilityStatus,
  children,
  clockMenu,
  messagesUnreadCount = 0,
  notificationsUnreadCount = 0,
  timeZones,
  timeZonesError,
  user,
}: {
  availabilityStatus: AvailabilityStatus | null;
  children: ReactNode;
  clockMenu: ClockMenuState;
  messagesUnreadCount?: number;
  notificationsUnreadCount?: number;
  timeZones: ClientTimeZoneSource[];
  timeZonesError?: string;
  user: AuthenticatedUser;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const navigation = navigationForRole(user.role);
  const trail = headerTrail(pathname);

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17rem] border-r border-border bg-surface/95 shadow-[1px_0_0_rgb(255_255_255_/_0.03)] lg:block">
        <SidebarContent
          messagesUnreadCount={messagesUnreadCount}
          navigation={navigation}
          pathname={pathname}
          userDesignation={user.designation}
          userEmployeeId={user.employeeId}
          userId={user.id}
          userName={user.name}
        />
      </aside>

      {menuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/65"
            onClick={() => setMenuOpen(false)}
            type="button"
          />
          <aside className="relative h-full w-[min(16rem,86vw)] border-r border-border bg-surface shadow-2xl">
            <button
              aria-label="Close navigation"
              className="ui-icon-btn absolute top-3 right-3 h-8 w-8"
              onClick={() => setMenuOpen(false)}
              type="button"
            >
              <X aria-hidden size={16} />
            </button>
            <SidebarContent
              messagesUnreadCount={messagesUnreadCount}
              navigation={navigation}
              onNavigate={() => setMenuOpen(false)}
              pathname={pathname}
              userDesignation={user.designation}
              userEmployeeId={user.employeeId}
              userId={user.id}
              userName={user.name}
            />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[17rem]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 overflow-visible border-b border-border bg-background/90 px-5 shadow-[0_1px_0_rgb(255_255_255_/_0.04)] backdrop-blur-xl sm:px-8">
          <button
            aria-expanded={menuOpen}
            aria-label="Open navigation"
            className="ui-icon-btn lg:hidden"
            onClick={() => setMenuOpen(true)}
            type="button"
          >
            <Menu aria-hidden size={16} />
          </button>
          <div className="min-w-0 flex-1 px-1 py-1">
            <p className="truncate text-[13px] font-medium text-muted">
              {trail.parent}
              <span className="mx-1.5 text-muted/45">/</span>
              <span className="font-semibold text-text-primary/90">{trail.current}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <GlobalSearch />
            <NotificationsBell count={notificationsUnreadCount} />
            <ClientTimeZones clients={timeZones} error={timeZonesError} />
            <div className="relative shrink-0 overflow-visible">
              <HeaderIdentity
                availabilityStatus={availabilityStatus}
                clockMenu={clockMenu}
                user={user}
              />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[96rem] p-4 sm:p-5">
          {children}
        </main>
      </div>
    </div>
  );
}

function SidebarContent({
  messagesUnreadCount,
  navigation,
  onNavigate,
  pathname,
  userDesignation,
  userEmployeeId,
  userId,
  userName,
}: {
  messagesUnreadCount: number;
  navigation: ReturnType<typeof navigationForRole>;
  onNavigate?: () => void;
  pathname: string;
  userDesignation: string;
  userEmployeeId: string;
  userId: string;
  userName: string;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border bg-gradient-to-br from-accent/[0.10] via-transparent to-transparent px-4 py-3">
        <Link
          aria-label="TUUO Customer Support Operations"
          className="group relative flex min-w-0 items-center gap-3 rounded-xl px-1.5 py-1.5 transition hover:bg-accent/[0.06]"
          href="/workspace/support-desk"
        >
          <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-blue-200/70 bg-gradient-to-br from-white via-slate-50 to-blue-100 shadow-[0_0_0_4px_rgb(59_130_246_/_0.08),0_6px_18px_rgb(0_0_0_/_0.15)] transition group-hover:border-blue-100 group-hover:shadow-[0_0_0_5px_rgb(59_130_246_/_0.12),0_7px_20px_rgb(59_130_246_/_0.2)]">
            <BrandLogo size="sm" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-[13px] font-semibold tracking-[-0.02em] text-text-primary">
              Customer Support
            </p>
            <p className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] text-accent uppercase">
              Operations
            </p>
          </div>
        </Link>
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        {navigation.map((group) => (
          <div className="mb-5" key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-[0.14em] text-muted/70 uppercase">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) =>
                item.children ? (
                  <NestedNavigation
                    item={item}
                    key={item.href}
                    onNavigate={onNavigate}
                    pathname={pathname}
                  />
                ) : (
                  <NavigationLink
                    active={pathname === item.href}
                    item={item}
                    key={item.href}
                    onNavigate={onNavigate}
                    trailing={
                      item.href === "/workspace/messages" ? (
                        <MessagesUnreadBadge
                          count={messagesUnreadCount}
                          key={messagesUnreadCount}
                        />
                      ) : undefined
                    }
                  />
                ),
              )}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border bg-elevated/25 p-3">
        <AccountMenu
          onNavigate={onNavigate}
          pathname={pathname}
          userDesignation={userDesignation}
          userEmployeeId={userEmployeeId}
          userId={userId}
          userName={userName}
        />
      </div>
    </div>
  );
}

function pathMatches(pathname: string, href: string): boolean {
  if (pathname === href) {
    return true;
  }
  return href === "/team/profile" && pathname.startsWith("/team/profile/");
}

function NestedNavigation({
  item,
  onNavigate,
  pathname,
}: {
  item: NavigationItem;
  onNavigate?: () => void;
  pathname: string;
}) {
  const childActive = item.children?.some((child) =>
    pathMatches(pathname, child.href),
  );
  const [open, setOpen] = useState(Boolean(childActive));
  const Icon = NAV_ICONS[item.href] ?? ChevronDown;

  if (childActive && !open) {
    setOpen(true);
  }

  return (
    <li>
      <button
        aria-expanded={open}
        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
          childActive
            ? "text-text-primary"
            : "text-muted hover:bg-hover-fill hover:text-text-primary"
        }`}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <Icon aria-hidden size={16} strokeWidth={1.75} />
        <span className="flex-1 text-left">{item.label}</span>
        <ChevronDown
          aria-hidden
          className={open ? "" : "-rotate-90"}
          size={14}
          strokeWidth={1.75}
        />
      </button>
      {open ? (
        <ul className="mt-1 space-y-0.5 border-l border-border/80 pl-3">
          {item.children?.map((child) => (
            <NavigationLink
              active={pathMatches(pathname, child.href)}
              item={child}
              key={child.href}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function NavigationLink({
  active,
  item,
  onNavigate,
  trailing,
}: {
  active: boolean;
  item: NavigationItem;
  onNavigate?: () => void;
  trailing?: ReactNode;
}) {
  const Icon = NAV_ICONS[item.href] ?? FileUp;

  return (
    <li>
      <Link
        aria-current={active ? "page" : undefined}
        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
          active
            ? "relative bg-accent/12 font-semibold text-accent shadow-[inset_0_0_0_1px_rgb(59_130_246_/_0.20)] before:absolute before:top-1/2 before:left-1 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-accent"
            : "text-muted hover:bg-hover-fill hover:text-text-primary"
        }`}
        href={item.href}
        onClick={onNavigate}
      >
        <Icon aria-hidden size={16} strokeWidth={1.75} />
        <span className="flex-1">{item.label}</span>
        {trailing}
      </Link>
    </li>
  );
}

function headerTrail(pathname: string): { parent: string; current: string } {
  const labels: Record<string, string> = {
    workspace: "Workspace",
    "support-desk": "Support Desk",
    assignment: "Assignment",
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
    return { parent: "Workspace", current: "Support Desk" };
  }

  const parentKey = parts[0] ?? "workspace";
  const currentKey = parts[parts.length - 1] ?? parentKey;
  const parent = labels[parentKey] ?? titleCase(parentKey);
  const current =
    parts.length === 1
      ? parent
      : (labels[currentKey] ?? titleCase(currentKey.replaceAll("-", " ")));

  if (pathname.startsWith("/workspace/tickets/") && parts.length > 2) {
    return { parent: "Workspace", current: "Ticket" };
  }
  if (pathname.startsWith("/team/profile/") && parts.length > 2) {
    return { parent: "Team", current: "Profile" };
  }
  if (pathname === "/clients/new") {
    return { parent: "Clients", current: "New client" };
  }
  if (pathname.startsWith("/clients/") && parts.length > 1) {
    return { parent: "Clients", current: "Client" };
  }
  if (pathname === "/leave/requests") {
    return { parent: "Leave", current: "Requests" };
  }

  return { parent, current };
}

function titleCase(value: string): string {
  return value
    .split(/[\s-]+/)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}
