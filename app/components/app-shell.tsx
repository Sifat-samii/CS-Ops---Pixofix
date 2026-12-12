"use client";

import {
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileUp,
  FolderUp,
  Handshake,
  History,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageSquare,
  Palmtree,
  Shield,
  Folder,
  Timer,
  UserPlus,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import type { AuthenticatedUser } from "../../lib/auth/guards";
import {
  navigationForRole,
  type NavigationItem,
} from "../../lib/auth/authorization";
import type { AvailabilityStatus } from "../../lib/availability/domain/status";
import { HeaderIdentity } from "./header-identity";
import type { ClockMenuState } from "../../lib/attendance/server/attendance-service";
import type { ClientTimeZoneSource } from "../../lib/clients/domain/time-zones";
import {
  isAssignmentPath,
  isHandoverPath,
  isTicketDetailPath,
  isTicketViewsPath,
  registeredPageTitleServerSnapshot,
  registeredPageTitleSnapshot,
  resolveShellPageTitle,
  shellPageTitleDisplay,
  subscribeRegisteredPageTitle,
} from "../../lib/shell/page-title";
import {
  subscribeTicketHeaderTab,
  ticketHeaderTabServerSnapshot,
  ticketHeaderTabSnapshot,
} from "../../lib/tickets/domain/ticket-session-tabs-store";
import {
  applySidebarMode,
  serverSidebarModeSnapshot,
  sidebarModeSnapshot,
  subscribeSidebarMode,
  toggleSidebarMode,
} from "../../lib/theme/sidebar";
import { AccountMenu } from "./account-menu";
import { BrandLogo } from "./brand-logo";
import { ClientTimeZones } from "./client-time-zones";
import { GlobalSearch } from "./global-search";
import { MessagesUnreadBadge } from "./messages-unread-badge";
import { NotificationsBell } from "./notifications-bell";
import { SidebarNavHint } from "./sidebar-nav-hint";
import { TicketWorkspaceTabs } from "./ticket-workspace-tabs";
import { ModalSurface } from "./modal";

const NAV_ICONS: Record<string, LucideIcon> = {
  "/workspace/support-desk": LayoutDashboard,
  "/workspace/messages": MessageSquare,
  "/workspace/assignment": UserPlus,
  "/workspace/assigned-task": ListChecks,
  "/workspace/tickets": Folder,
  "/workspace/files": FolderUp,
  "/workspace/handover": Handshake,
  "/roster/current": CalendarDays,
  "/roster/history": History,
  "/roster/overtime": Timer,
  "/leave/requests": Palmtree,
  "/leave/balances": Wallet,
  "/leave/history": History,
  "/team/profile": Users,
  "/team/user-management": Shield,
  "/attendance": Clock3,
  "/attendance/history": CalendarClock,
  "/analytics": BarChart3,
  "/admin/email-events": Inbox,
  "/clients": Building2,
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
  const sidebarMode = useSyncExternalStore(
    subscribeSidebarMode,
    sidebarModeSnapshot,
    serverSidebarModeSnapshot,
  );
  const collapsed = sidebarMode === "collapsed";
  const pathname = usePathname();
  const navigation = navigationForRole(user.role);
  const registeredTitle = useSyncExternalStore(
    subscribeRegisteredPageTitle,
    registeredPageTitleSnapshot,
    registeredPageTitleServerSnapshot,
  );
  const resolvedTitle = resolveShellPageTitle(registeredTitle, pathname);
  const pageTitle = shellPageTitleDisplay(resolvedTitle);
  const ticketDetail = isTicketDetailPath(pathname);
  const flushMain =
    isTicketDetailPath(pathname) ||
    isTicketViewsPath(pathname) ||
    isAssignmentPath(pathname) ||
    isHandoverPath(pathname);
  const headerTab = useSyncExternalStore(
    subscribeTicketHeaderTab,
    ticketHeaderTabSnapshot,
    ticketHeaderTabServerSnapshot,
  );

  function handleSidebarToggle() {
    applySidebarMode(toggleSidebarMode(sidebarMode));
  }

  const documentTitle = ticketDetail && headerTab
    ? `#${headerTab.number} ${headerTab.subject}`
    : pageTitle.title;
  useEffect(() => {
    document.title = `${documentTitle} · TUUO CS Ops`;
  }, [documentTitle]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-text-primary">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="app-sidebar fixed inset-y-0 left-0 z-30 hidden h-dvh border-r border-border bg-surface/95 shadow-[1px_0_0_rgb(255_255_255_/_0.03)] lg:flex lg:flex-col">
        <SidebarContent
          collapsed={collapsed}
          messagesUnreadCount={messagesUnreadCount}
          navigation={navigation}
          pathname={pathname}
          userDesignation={user.designation}
          userEmployeeId={user.employeeId}
          userId={user.id}
          userName={user.name}
        />
        <SidebarCollapseButton collapsed={collapsed} onToggle={handleSidebarToggle} />
      </aside>

      {menuOpen ? (
        <ModalSurface label="Navigation" className="!m-0 !h-dvh !max-h-dvh w-[min(17rem,86vw)] max-w-none border-0 border-r border-border bg-surface p-0" onClose={() => setMenuOpen(false)}>
          <aside className="relative h-full">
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
        </ModalSurface>
      ) : null}

      <div className="app-shell-offset flex min-h-dvh flex-col">
        <header
          className={
            ticketDetail
              ? "sticky top-0 z-20 flex h-16 shrink-0 items-stretch gap-2 overflow-visible bg-background pr-4 pl-0 sm:pr-5"
              : "sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 overflow-visible border-b border-border bg-background/90 pl-5 pr-4 shadow-[0_1px_0_rgb(255_255_255_/_0.04)] backdrop-blur-xl sm:pl-8 sm:pr-5"
          }
        >
          <button
            aria-expanded={menuOpen}
            aria-label="Open navigation"
            className={`ui-icon-btn lg:hidden ${ticketDetail ? "self-center" : ""}`}
            onClick={() => setMenuOpen(true)}
            type="button"
          >
            <Menu aria-hidden size={16} />
          </button>
          {ticketDetail ? (
            <>
              <h1 className="sr-only" id={resolvedTitle.titleId}>
                {headerTab ? `#${headerTab.number}` : pageTitle.title}
              </h1>
              <div className="flex h-full min-w-0 flex-1 items-stretch self-stretch">
                {headerTab ? <TicketWorkspaceTabs current={headerTab} /> : null}
              </div>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1 py-0.5">
              {pageTitle.kicker ? (
                <p className="ui-kicker truncate leading-none max-sm:hidden">{pageTitle.kicker}</p>
              ) : null}
              <h1
                className={`truncate text-[15px] font-semibold tracking-[-0.02em] text-text-primary ${
                  pageTitle.kicker ? "sm:mt-0.5" : ""
                }`}
                id={resolvedTitle.titleId}
              >
                {isTicketViewsPath(pathname) ? (
                  <>
                    <span className="sm:hidden">Ticket Views</span>
                    <span className="max-sm:hidden">{pageTitle.title}</span>
                  </>
                ) : (
                  pageTitle.title
                )}
              </h1>
            </div>
          )}
          <div
            className={`flex shrink-0 items-center gap-2 ${ticketDetail ? "self-center" : ""}`}
          >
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
        <main
          id="main-content"
          tabIndex={-1}
          className={
            flushMain
              ? "flex w-full flex-1 flex-col"
              : "flex w-full flex-1 flex-col p-4 sm:p-5"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}

function SidebarContent({
  collapsed = false,
  messagesUnreadCount,
  navigation,
  onNavigate,
  pathname,
  userDesignation,
  userEmployeeId,
  userId,
  userName,
}: {
  collapsed?: boolean;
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
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="sidebar-brand-wrap relative flex h-[var(--header)] shrink-0 items-center border-b border-border bg-gradient-to-br from-accent/[0.10] via-transparent to-transparent px-4">
        <SidebarNavHint disabled={!collapsed} label="Customer Support Operations">
          <Link
            aria-label="TUUO Customer Support Operations"
            className="sidebar-brand group relative flex min-w-0 items-center gap-3 rounded-xl px-1.5 py-1.5 transition hover:bg-accent/[0.06]"
            href="/workspace/support-desk"
          >
            <span className="sidebar-brand-mark relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-blue-200/70 bg-gradient-to-br from-white via-slate-50 to-blue-100 shadow-[0_0_0_4px_rgb(59_130_246_/_0.08),0_6px_18px_rgb(0_0_0_/_0.15)] transition group-hover:border-blue-100 group-hover:shadow-[0_0_0_5px_rgb(59_130_246_/_0.12),0_7px_20px_rgb(59_130_246_/_0.2)]">
              <BrandLogo size="sm" />
            </span>
            <div className="sidebar-brand-copy min-w-0 leading-tight">
              <p className="text-[13px] font-semibold tracking-[-0.02em] text-text-primary">
                Customer Support
              </p>
              <p className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] text-accent uppercase">
                Operations
              </p>
            </div>
          </Link>
        </SidebarNavHint>
      </div>

      <nav
        aria-label="Primary navigation"
        className="sidebar-nav min-h-0 flex-1 overflow-y-auto px-3 py-4"
      >
        {navigation.map((group) => (
          <div className="sidebar-group mb-5" key={group.label}>
            <p className="sidebar-group-label mb-1.5 px-3 text-[10px] font-semibold tracking-[0.14em] text-muted/70 uppercase">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) =>
                item.children ? (
                  <NestedNavigation
                    collapsed={collapsed}
                    item={item}
                    key={item.href}
                    onNavigate={onNavigate}
                    pathname={pathname}
                  />
                ) : (
                  <NavigationLink
                    active={pathname === item.href}
                    collapsed={collapsed}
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

      <div className="sidebar-account-wrap border-t border-border bg-elevated/25 p-3">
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

function navItemClass(active: boolean): string {
  return `sidebar-nav-item relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
    active
      ? "bg-accent/12 font-semibold text-accent shadow-[inset_0_0_0_1px_rgb(59_130_246_/_0.20)] before:absolute before:top-1/2 before:left-1 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-accent"
      : "text-muted hover:bg-hover-fill hover:text-text-primary"
  }`;
}

function flyoutItemClass(active: boolean): string {
  return `flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-[13px] transition ${
    active
      ? "bg-accent/15 font-medium text-accent"
      : "text-text-primary/90 hover:bg-hover-fill"
  }`;
}

function NestedNavigation({
  collapsed = false,
  item,
  onNavigate,
  pathname,
}: {
  collapsed?: boolean;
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

  const childLinks = (
    // `role="none"` on the wrappers keeps `menu` -> `menuitem` adjacent, which
    // an implicit list/listitem pair between them would break.
    <ul className="space-y-0.5" role="none">
      {item.children?.map((child) => (
        <li key={child.href} role="none">
          <Link
            aria-current={pathMatches(pathname, child.href) ? "page" : undefined}
            className={flyoutItemClass(pathMatches(pathname, child.href))}
            href={child.href}
            onClick={onNavigate}
            role="menuitem"
          >
            {child.label}
          </Link>
        </li>
      ))}
    </ul>
  );

  if (collapsed) {
    return (
      <li>
        <SidebarNavHint label={item.label} menu={childLinks}>
          <Link
            aria-current={childActive ? "page" : undefined}
            aria-haspopup="menu"
            aria-label={item.label}
            className={navItemClass(Boolean(childActive))}
            href={item.href}
            onClick={onNavigate}
          >
            <Icon aria-hidden size={16} strokeWidth={1.75} />
            <span className="sidebar-label flex-1 text-left">{item.label}</span>
          </Link>
        </SidebarNavHint>
      </li>
    );
  }

  return (
    <li>
      <button
        aria-expanded={open}
        className={`sidebar-nav-item relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
          childActive
            ? "text-text-primary"
            : "text-muted hover:bg-hover-fill hover:text-text-primary"
        }`}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <Icon aria-hidden size={16} strokeWidth={1.75} />
        <span className="sidebar-label flex-1 text-left">{item.label}</span>
        <ChevronDown
          aria-hidden
          className={`sidebar-chevron ${open ? "" : "-rotate-90"}`}
          size={14}
          strokeWidth={1.75}
        />
      </button>
      {open ? (
        <ul className="sidebar-children mt-1 space-y-0.5 border-l border-border/80 pl-3">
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
  collapsed = false,
  item,
  onNavigate,
  trailing,
}: {
  active: boolean;
  collapsed?: boolean;
  item: NavigationItem;
  onNavigate?: () => void;
  trailing?: ReactNode;
}) {
  const Icon = NAV_ICONS[item.href] ?? FileUp;

  return (
    <li>
      <SidebarNavHint disabled={!collapsed} label={item.label}>
        <Link
          aria-current={active ? "page" : undefined}
          aria-label={item.label}
          className={navItemClass(active)}
          href={item.href}
          onClick={onNavigate}
        >
          <Icon aria-hidden size={16} strokeWidth={1.75} />
          <span className="sidebar-label flex-1">{item.label}</span>
          {trailing}
        </Link>
      </SidebarNavHint>
    </li>
  );
}

function SidebarCollapseButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <SidebarNavHint className="sidebar-collapse-hit" label={label}>
      <button
        aria-expanded={!collapsed}
        aria-label={label}
        onClick={onToggle}
        type="button"
      >
        <span className="sidebar-collapse-chip">
          {collapsed ? (
            <ChevronRight aria-hidden size={18} strokeWidth={2} />
          ) : (
            <ChevronLeft aria-hidden size={18} strokeWidth={2} />
          )}
        </span>
      </button>
    </SidebarNavHint>
  );
}

