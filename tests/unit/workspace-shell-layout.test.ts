import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "vitest";

test("workspace shell fills the viewport for every role", () => {
  const source = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );

  expect(source).toContain(
    'className="flex min-h-dvh flex-col bg-background text-text-primary"',
  );
  expect(source).toContain("app-shell-offset flex min-h-dvh flex-col");
  expect(source).toContain("flex w-full flex-1 flex-col p-4 sm:p-5");
  expect(source).toContain("hidden h-dvh");
  expect(source).toContain("lg:flex lg:flex-col");
  expect(source).not.toContain("max-w-[96rem]");
});

test("shell header shows the page title instead of a breadcrumb trail", () => {
  const shell = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );
  const header = readFileSync(
    resolve(process.cwd(), "app/components/page-header.tsx"),
    "utf8",
  );

  expect(shell).toContain("resolveShellPageTitle");
  expect(shell).toContain("shellPageTitleDisplay");
  expect(shell).not.toContain("mx-1.5 text-muted/45");
  expect(header).toContain("registerPageTitle");
  expect(header).not.toContain("ui-title");
  expect(header).not.toContain("ui-subtitle");
});

test("route loading skeletons do not reserve an in-page title block", () => {
  const protectedLoading = readFileSync(
    resolve(process.cwd(), "app/(protected)/loading.tsx"),
    "utf8",
  );
  const sectionLoading = readFileSync(
    resolve(process.cwd(), "app/(protected)/workspace/[section]/loading.tsx"),
    "utf8",
  );
  const ticketLoading = readFileSync(
    resolve(
      process.cwd(),
      "app/(protected)/workspace/tickets/[ticketId]/loading.tsx",
    ),
    "utf8",
  );

  expect(protectedLoading).not.toContain("lg:pl-[var(--sidebar)]");
  expect(protectedLoading).not.toContain("h-3 w-24");
  expect(sectionLoading).not.toContain("h-10 w-64");
  expect(ticketLoading).not.toContain("h-3 w-28");
});

test("ticket conversation pane is tall and scrolls the message list inside it", () => {
  const shell = readFileSync(
    resolve(process.cwd(), "app/components/ticket-workspace-shell.tsx"),
    "utf8",
  );
  const thread = readFileSync(
    resolve(process.cwd(), "app/components/ticket-thread.tsx"),
    "utf8",
  );
  const detail = readFileSync(
    resolve(process.cwd(), "app/components/ticket-detail-workspace.tsx"),
    "utf8",
  );
  const forms = readFileSync(
    resolve(process.cwd(), "app/components/ticket-conversation-composer.tsx"),
    "utf8",
  );
  const signature = readFileSync(
    resolve(process.cwd(), "app/components/ticket-reply-signature.tsx"),
    "utf8",
  );

  expect(shell).toContain("h-[calc(100dvh-var(--header))]");
  expect(shell).not.toContain("h-[calc(100dvh-var(--header)-2.5rem)]");
  expect(shell).toContain("overflow-hidden");
  expect(shell).toContain("max-xl:min-h-[28rem]");
  expect(shell).toContain("xl:grid-cols-[18rem_minmax(0,1fr)_auto]");
  expect(shell).toContain("grid-rows-[minmax(0,1fr)_auto]");
  expect(shell).not.toContain("col-span-full");
  expect(shell).toContain("shadow-[0_8px_28px_rgb(15_23_42_/_0.06)]");
  expect(shell).toContain("shadow-[0_-6px_18px_rgb(15_23_42_/_0.04)]");
  expect(shell).toContain('id="ticket-workspace-footer"');
  expect(shell).toContain("empty:hidden");
  expect(shell).toContain('id="ticket-customer-context"');
  expect(shell).toContain("max-xl:min-h-[22rem]");
  expect(shell).toContain('key="ticket-workspace-context"');
  expect(shell).toContain('key="ticket-workspace-more"');
  expect(thread).toContain("overflow-y-scroll");
  expect(thread).toContain("overscroll-contain");
  expect(thread).toContain("h-full min-h-0");
  expect(thread).toContain("text-sm leading-5");
  expect(thread).toContain("gmailDisplayLines");
  expect(thread).toContain("text-[#1155cc]");
  expect(thread).toContain("text-[#5e5e5e]");
  expect(thread).toContain('target="_blank"');
  expect(thread).toContain('rel="noreferrer"');
  expect(thread).toContain("space-y-2.5 px-3 py-3");
  expect(thread).toContain("max-w-[min(100%,48rem)]");
  expect(thread).toContain("px-3 py-2.5");
  expect(thread).toContain("shadow-[0_1px_3px_rgb(15_23_42_/_0.06)]");
  expect(thread).not.toContain("text-[15px]");
  expect(thread).not.toContain("leading-7");
  expect(thread).not.toContain("rounded-2xl");
  expect(thread).toContain("justify-between");
  expect(thread).toContain("tabular-nums");
  expect(thread).toContain("flex-nowrap");
  expect(detail).toContain("grid-rows-[auto_minmax(12rem,1fr)_auto]");
  expect(detail).toContain("max-h-52");
  expect(detail).toContain("TicketAiAssistPanel");
  expect(detail).toContain("TicketGuidancePanel");
  expect(detail).toContain("TicketAttachmentsPanel");
  expect(detail).toContain("TicketActivityPanel");
  expect(detail).not.toContain('storageKey="ticket-rail-ai"');
  expect(detail).not.toContain("Email attachments");
  expect(detail).not.toContain("External assets");
  expect(forms).toContain("min-h-20");
  expect(forms).toContain("resize-none");
  expect(forms).not.toContain("First response needed");
  expect(forms).toContain("Attach files");
  expect(forms).toContain("Add CC");
  expect(forms).toContain("Minimize reply");
  expect(forms).toContain("Expand reply");
  expect(forms).toContain("ticket-composer-body");
  expect(forms).toContain("ComposerAttachRow");
  expect(forms).toMatch(/\bTo\b[\s\S]*\bFrom\b[\s\S]*\bCc\b/);
  expect(forms).not.toContain('name="to"');
  expect(forms).toContain("leading-5");
  expect(thread).toContain("TicketAttachmentChip");
  const chip = readFileSync(
    resolve(process.cwd(), "app/components/ticket-attachment-chip.tsx"),
    "utf8",
  );
  expect(chip).toContain("ticketAttachmentUrl");
  expect(signature).toContain("w-24");
  expect(signature).not.toContain("border-t border-border/80");
  expect(thread).not.toContain("max-xl:max-h-[min(70vh,40rem)]");
  expect(thread).not.toContain("max-xl:h-[min(80vh,48rem)]");
});

test("ticket context rail is a Zendesk-style icon strip beside the customer drawer", () => {
  const panel = readFileSync(
    resolve(process.cwd(), "app/components/ticket-customer-panel.tsx"),
    "utf8",
  );
  const rail = readFileSync(
    resolve(process.cwd(), "app/components/ticket-context-rail.tsx"),
    "utf8",
  );

  expect(panel).toContain("TicketContextRail");
  expect(panel).toContain("TICKET_CONTEXT_DRAWER_KEY");
  expect(panel).toContain('useState<TicketContextRailAppId>("client")');
  expect(panel).not.toContain("isNextBestActionKind");
  expect(panel).toContain('activeApp === "ai"');
  expect(panel).toContain('activeApp === "knowledge"');
  expect(panel).toContain('activeApp === "attachments"');
  expect(panel).toContain('activeApp === "activity"');
  expect(rail).toContain('id: "client"');
  expect(rail).toContain('id: "ai"');
  expect(rail).toContain('id: "knowledge"');
  expect(rail).toContain('id: "attachments"');
  expect(rail).toContain('id: "activity"');
  expect(rail).toContain('label: "Client details"');
  expect(rail).toContain('label: "AI assist"');
  expect(rail).toContain('label: "Knowledge base"');
  expect(rail).toContain('label: "Attachments"');
  expect(rail).toContain('label: "Activity"');
  expect(rail).toContain("aria-label=\"Ticket context\"");
});

test("shift play opens ticket detail without forcing AI assist", () => {
  const play = readFileSync(
    resolve(process.cwd(), "app/components/desk-play.tsx"),
    "utf8",
  );
  const claimRail = readFileSync(
    resolve(process.cwd(), "app/components/desk-claim-rail.tsx"),
    "utf8",
  );

  expect(claimRail).toContain("`/workspace/tickets/${row.id}`");
  expect(play).not.toContain("?nba=");
  expect(claimRail).not.toContain("?nba=");
});

test("ticket session tabs hydrate from the current ticket only", () => {
  const source = readFileSync(
    resolve(process.cwd(), "app/components/ticket-workspace-tabs.tsx"),
    "utf8",
  );

  expect(source).toContain("useSyncExternalStore");
  expect(source).toContain("getTicketWorkspaceTabsServerSnapshot");
  expect(source).not.toContain("useState<TicketWorkspaceTab[]>");
  expect(source).toContain("ticketTabPartyName");
  expect(source).toMatch(/ticketTabPartyName[\s\S]*TicketChromeBadge/);
  expect(source).toContain("py-2.5 pr-8 pl-3.5");
  expect(source).not.toContain("max-w-[8.75rem]");
  expect(source).not.toContain("min-w-[13.5rem]");
  expect(source).not.toContain("overflow-x-auto");
  expect(source).not.toContain("w-max");
  expect(source).toContain("overflow-hidden");
  expect(source).toContain("max-w-full");
  expect(source).toContain("whitespace-nowrap");
  expect(source).toContain("ticket-session-tab-selected");
  expect(source).toContain("{tab.subject}");
  expect(source).toMatch(/>\s*Add\s*</);
  expect(source).toContain("h-full");
  expect(source).toContain("self-center");
  expect(source).not.toContain("mb-1.5");
  expect(source).not.toContain("ticket-session-tab-party");
  expect(source).not.toContain("border-b-surface");
  expect(source).not.toContain("shadow-[inset_0_2px_0_0_var(--accent)]");
});

test("ticket session tabs use Chrome scooped corners to join the body", () => {
  const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");

  expect(css).toContain(".ticket-session-tab-selected");
  expect(css).toContain("radial-gradient");
  expect(css).toContain("background: var(--background)");
  expect(css).toContain("min-width: 0");
  expect(css).toContain("max-width: 18rem");
  expect(css).toContain("flex: 1 1 8rem");
  expect(css).toContain("border-radius: 0");
  expect(css).not.toContain("border-radius: 10px 10px 0 0");
  expect(css).toContain("0 -2px 12px");
  expect(css).not.toContain("margin-left: 0.15rem");
  expect(css).not.toContain(
    "color-mix(in srgb, var(--accent) 12%, var(--surface))",
  );
  expect(css).not.toContain(".ticket-session-tab-party");
});

test("ticket detail attaches session tabs to the shell header", () => {
  const appShell = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );
  const workspace = readFileSync(
    resolve(process.cwd(), "app/components/ticket-workspace-shell.tsx"),
    "utf8",
  );
  const detail = readFileSync(
    resolve(process.cwd(), "app/components/ticket-detail-workspace.tsx"),
    "utf8",
  );

  expect(appShell).toContain("isTicketDetailPath");
  expect(appShell).toContain("TicketWorkspaceTabs");
  expect(appShell).toContain("pr-4 pl-0 sm:pr-5");
  expect(workspace).toContain("TicketHeaderTabBridge");
  expect(workspace).not.toContain("<TicketWorkspaceTabs");
  expect(workspace).toContain("border-b border-border");
  expect(detail).toContain("statusBadgeTone(ticket.status)");
  expect(detail).toContain("statusLabel(ticket.status)");
  expect(detail).toContain("priorityBadgeTone(ticket.priority)");
});

test("ticket views uses a flush two-pane workspace matching ticket detail chrome", () => {
  const appShell = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );
  const page = readFileSync(
    resolve(
      process.cwd(),
      "app/(protected)/workspace/tickets/(views)/page.tsx",
    ),
    "utf8",
  );
  const shell = readFileSync(
    resolve(process.cwd(), "app/components/ticket-views-shell.tsx"),
    "utf8",
  );
  const rail = readFileSync(
    resolve(process.cwd(), "app/components/ticket-views-rail.tsx"),
    "utf8",
  );
  const table = readFileSync(
    resolve(process.cwd(), "app/components/ticket-table.tsx"),
    "utf8",
  );
  const loading = readFileSync(
    resolve(
      process.cwd(),
      "app/(protected)/workspace/tickets/(views)/loading.tsx",
    ),
    "utf8",
  );

  const listInclude = readFileSync(
    resolve(process.cwd(), "lib/tickets/server/ticket-service.ts"),
    "utf8",
  );

  expect(appShell).toContain("isTicketViewsPath");
  expect(appShell).toContain("isAssignmentPath");
  expect(appShell).toContain("isTicketDetailPath(pathname)");
  expect(appShell).toContain("isTicketViewsPath(pathname)");
  expect(appShell).toContain("isAssignmentPath(pathname)");
  expect(page).toContain("TicketViewsShell");
  expect(page).not.toContain("space-y-4 pb-6");
  expect(shell).toContain("h-[calc(100dvh-var(--header))]");
  expect(shell).toContain("xl:grid-cols-[18rem_minmax(0,1fr)");
  expect(shell).toContain("ticket-views-manager");
  expect(shell).toContain("View manager");
  expect(shell).toContain("Manage custom views");
  expect(shell).toContain("xl:w-[28rem]");
  expect(shell).not.toContain("xl:w-[22.5rem]");
  expect(rail).toContain("bg-accent/10");
  expect(rail).toContain("shadow-[inset_3px_0_0_var(--accent)]");
  expect(rail).toContain("border-b border-border px-3 py-2.5");
  expect(rail).toContain("hover:bg-accent/[0.04]");
  expect(rail).not.toContain("rounded-md px-3 py-2");
  expect(rail).not.toContain("line-clamp-2");
  expect(rail).not.toContain("ui-kicker");
  expect(rail).toContain(">Ticket Views</h2>");
  expect(rail).toContain('label="Noise emails"');
  expect(rail).toContain("railGroup");
  expect(table).toContain("TicketChromeBadge");
  expect(table).toContain("statusBadgeTone(row.status)");
  expect(table).toContain("priorityBadgeTone(priority)");
  expect(table).toContain(">Requested</th>");
  expect(table).not.toContain(">Followers</th>");
  expect(table).not.toContain(">Tags</th>");
  expect(table).toContain("formatDeskDate(row.createdAt)");
  expect(table).toContain("ViewsPriorityBadge");
  expect(table).toContain("ViewsSlaBadge");
  expect(table).toContain("ViewsNoiseBadge");
  expect(table).toContain("!row.actionable");
  expect(table).toContain("slaBadgeTone(state)");
  expect(listInclude).toMatch(/ticketListInclude[\s\S]*followers:/);
  expect(loading).toContain("h-[calc(100dvh-var(--header))]");
});

test("ticket views manager create form is operator-facing", () => {
  const manager = readFileSync(
    resolve(process.cwd(), "app/components/ticket-views-manager.tsx"),
    "utf8",
  );

  expect(manager).toContain("slugFromViewName");
  expect(manager).toContain("statusLabel");
  expect(manager).toContain("priorityLabel");
  expect(manager).toContain("Whose tickets");
  expect(manager).toContain("Any of these tags");
  expect(manager).toContain("All of these tags");
  expect(manager).toContain("Only Admins can see this view");
  expect(manager).toContain("Leave unchecked to include all");
  expect(manager).toContain("No custom views yet. Create one above.");
  expect(manager).toContain('aria-label="System views"');
  expect(manager).toContain('aria-label="Custom views"');
  expect(manager).toContain('aria-label="Saved views"');
  expect(manager).not.toContain('name="slug"');
  expect(manager).not.toContain("Tags (any, comma-separated)");
});

test("ticket detail hierarchy recedes chrome around the conversation", () => {
  const metadata = readFileSync(
    resolve(process.cwd(), "app/components/ticket-metadata-panel.tsx"),
    "utf8",
  );
  const detail = readFileSync(
    resolve(process.cwd(), "app/components/ticket-detail-workspace.tsx"),
    "utf8",
  );
  const forms = readFileSync(
    resolve(process.cwd(), "app/components/ticket-conversation-composer.tsx"),
    "utf8",
  );
  const history = readFileSync(
    resolve(process.cwd(), "app/components/ticket-interaction-history.tsx"),
    "utf8",
  );

  expect(metadata).toContain("py-3 last:border-b-0");
  expect(metadata).toContain("text-[11px] font-medium tracking-wide text-muted");
  expect(detail).toContain("items-center justify-between");
  expect(forms).toContain("ui-btn ui-btn-primary min-h-9 px-4");
  expect(forms).toContain("ui-btn min-h-9 px-4");
  expect(history).toContain("font-medium text-text-primary");
});

test("assignment board is a flush kanban with shift tabs and one assign control", () => {
  const appShell = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );
  const board = readFileSync(
    resolve(process.cwd(), "app/components/assignment-board.tsx"),
    "utf8",
  );
  const page = readFileSync(
    resolve(process.cwd(), "app/(protected)/workspace/assignment/page.tsx"),
    "utf8",
  );
  const loading = readFileSync(
    resolve(
      process.cwd(),
      "app/(protected)/workspace/assignment/loading.tsx",
    ),
    "utf8",
  );

  expect(appShell).toContain("isAssignmentPath");
  expect(appShell).toContain("isAssignmentPath(pathname)");
  expect(page).toContain("AssignmentBoardView");
  expect(page).toContain("parseAssignmentShiftFilter");
  expect(board).toContain("h-[calc(100dvh-var(--header))]");
  expect(board).toContain('aria-label="Shift"');
  expect(board).toContain("-mb-px flex items-center border-b-2");
  expect(board).toContain("border-accent font-semibold text-text-primary");
  expect(board).not.toContain("Assignment</h2>");
  expect(board).not.toContain("shadow-[inset_3px_0_0_var(--accent)]");
  expect(board).not.toContain("ring-1 ring-accent/15");
  expect(board).not.toContain("rounded-lg border border-border bg-background/70");
  expect(board).toContain("Assign selected ticket");
  expect(board).toContain("PresenceAvatar");
  expect(board).toContain("shiftName");
  expect(board).toContain("shiftBadgeTone");
  expect(board).toContain("sticky left-0");
  expect(board).toContain("statusBadgeTone");
  expect(board).toContain("priorityBadgeTone");
  expect(board).toContain("clientName");
  expect(board).toContain("TicketOpenLink");
  expect(board).toContain("ticketNumberLabel");
  expect(board).toContain("Open ");
  expect(board).toContain("useOptimistic");
  expect(board).toContain("startTransition");
  expect(board).toContain("setTicketAssigneeAction");
  expect(board).toContain("Drop to unassign");
  expect(board).toContain("Online, Busy, or On Break");
  expect(board).toContain("parseAssignmentDragTicketId");
  expect(board).not.toContain("ui-panel min-w-[18rem]");
  expect(loading).toContain("h-[calc(100dvh-var(--header))]");
});

test("handover is a flush workspace with chips, footer actions, and chrome badges", () => {
  const appShell = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );
  const workspace = readFileSync(
    resolve(process.cwd(), "app/components/handover-workspace.tsx"),
    "utf8",
  );
  const page = readFileSync(
    resolve(process.cwd(), "app/(protected)/workspace/handover/page.tsx"),
    "utf8",
  );
  const loading = readFileSync(
    resolve(
      process.cwd(),
      "app/(protected)/workspace/handover/loading.tsx",
    ),
    "utf8",
  );
  const error = readFileSync(
    resolve(process.cwd(), "app/(protected)/workspace/handover/error.tsx"),
    "utf8",
  );

  expect(appShell).toContain("isHandoverPath");
  expect(appShell).toContain("isHandoverPath(pathname)");
  expect(page).toContain("PageHeader");
  expect(page).toContain('kicker="Workspace"');
  expect(page).toContain('title="Handover"');
  expect(workspace).toContain("h-[calc(100dvh-var(--header))]");
  expect(workspace).toContain('role="tablist"');
  expect(workspace).toContain("border-b-2");
  expect(workspace).toContain("Incoming");
  expect(workspace).toContain("Outgoing");
  expect(workspace).not.toContain("text-[15px] font-semibold tracking-[-0.03em]");
  expect(workspace).toContain("Send for acknowledgment");
  expect(workspace).toContain("Accept handover");
  expect(workspace).toContain("Cancel stuck handover");
  expect(workspace).toContain('aria-expanded={open}');
  expect(workspace).toContain("colSpan={5}");
  expect(workspace).toContain("Show tickets");
  expect(workspace).toContain("Hide tickets");
  expect(workspace).toContain("TicketOpenLink");
  expect(workspace).toContain("ticketNumberLabel");
  expect(workspace).toContain("TicketChromeBadge");
  expect(workspace).toContain("statusBadgeTone");
  expect(workspace).toContain("priorityBadgeTone");
  expect(workspace).toContain("PresenceAvatar");
  expect(workspace).toContain("shiftBadgeTone");
  expect(workspace).toContain("Employee");
  expect(workspace).not.toContain(
    "No executive is rostered on the next shift. Ask Admin.",
  );
  expect(workspace).toContain("w-[22.5rem]");
  expect(workspace).toContain("w-[18rem]");
  expect(workspace).toContain("divide-y divide-border");
  expect(workspace).not.toContain("ui-panel space-y-5 p-5");
  expect(loading).toContain("h-[calc(100dvh-var(--header))]");
  expect(error).toContain("ui-panel-dashed");
});

test("desktop sidebar collapse is a seam chip that appears on sidebar hover or focus", () => {
  const appShell = readFileSync(
    resolve(process.cwd(), "app/components/app-shell.tsx"),
    "utf8",
  );
  const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");
  const brandBlock = appShell.slice(
    appShell.indexOf("sidebar-brand-wrap"),
    appShell.indexOf("sidebar-nav"),
  );

  expect(brandBlock).not.toContain("SidebarCollapseButton");
  expect(appShell).toContain("sidebar-collapse-hit");
  expect(appShell).toContain("sidebar-collapse-chip");
  expect(appShell).not.toContain("absolute top-1/2 -right-3");
  expect(css).toContain(".sidebar-collapse-hit");
  expect(css).toContain(".sidebar-collapse-chip");
  expect(css).toContain(".app-sidebar:hover .sidebar-collapse-chip");
  expect(css).toContain(
    ".sidebar-collapse-hit button:focus-visible .sidebar-collapse-chip",
  );
  const chipBlock = css.slice(css.indexOf(".sidebar-collapse-chip {"));
  expect(chipBlock).toContain("opacity: 0");
  expect(chipBlock).toContain("height: 2.5rem");
});
