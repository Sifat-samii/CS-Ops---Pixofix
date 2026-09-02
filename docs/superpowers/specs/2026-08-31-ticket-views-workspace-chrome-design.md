# TUUO CS Ops Ticket Views Workspace Chrome Design

Date: 2026-08-31
Last updated: 2026-09-02
Status: Approved, shipped

Related: [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md) (views engine, query, roles — still authoritative for data), [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md) (visual family), [2026-09-01-ticket-views-manager-ux-design.md](./2026-09-01-ticket-views-manager-ux-design.md) (authoritative for the Admin Manage create/edit form), [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md) (left-rail catalog and Noise group), [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (workstream listing; Admin Client mail / Portal mail). This file is authoritative for `/workspace/tickets` chrome only.

## Goal

Make Ticket Views look and flow like the ticket-detail workspace: a flush, viewport-capped two-pane agent list, compact type, solid status badges with outlined priority, and an Admin Manage drawer on a right icon rail. Query semantics, bulk actions, and `canOpen` stay as in the 2026-08-29 spec. Workstream listing (both streams by default; Admin **Client mail** / **Portal mail**) follows [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md). The left-rail catalog, extra system views, and Admin Noise group follow [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md).

## Layout

TUUO sidebar and header stay. Views keeps the normal header (kicker Workspace / title Ticket Management, header border). It does **not** use session tabs or the ticket-detail header (no `pl-0`, no scooped tab join). `AppShell` drops main padding on this path the same way it does for ticket detail (`isTicketViewsPath`).

The workspace is full-bleed under the header: `h-[calc(100dvh-var(--header))]`, `border-b border-border bg-surface`, the same outer shadow as `TicketWorkspaceShell`. Grid: `xl:grid-cols-[18rem_minmax(0,1fr)]` for executives; Admin adds `_auto` for the Manage rail. Phone stacks the rail (`max-xl:max-h-48`) then the table (`max-xl:min-h-[28rem]`).

- **Left (18rem):** Compact views list. Header is **Ticket Views** plus Admin **Manage**, vertically centered (no **Views** kicker). The Ticket Views list is full-bleed under a top rule. Each item is a **name + count** row with `border-b`, matching handover incoming: selected uses `bg-accent/10` plus `shadow-[inset_3px_0_0_var(--accent)]` (no rounded pill). Hover is `bg-accent/[0.04]`. Description is the link `title` only — not a second visible line. After custom views, Admin has a divider and a **Noise** heading with **Noise emails**. Admin **Manage** in the rail header toggles the drawer. Executives never see Manage or Noise. Catalog and predicates: [2026-09-01-ticket-views-default-views-design.md](./2026-09-01-ticket-views-default-views-design.md).
- **Center:** Two-line header strip matching ticket-detail conversation chrome: line 1 is the active view name (`text-[15px] font-semibold tracking-[-0.03em]`) and `{n} total`; line 2 is the existing GET filter form plus sort chips and Clear filters. The table fills `minmax(0,1fr)` and scrolls. Pagination sits in a footer strip (`border-t`). Bulk bar sits below the table scroller when a selection or result exists.
- **Right (Admin only):** Icon rail (`w-10`) labeled View manager. One app: **Manage custom views**. Clicking the icon or the left-rail Manage button opens the drawer (`xl:w-[28rem]`); clicking again closes it. Closed default (`TICKET_VIEWS_MANAGE_DRAWER_KEY`). Open state lives in `sessionStorage` so a filter GET does not lose the drawer. The manager keeps `id="ticket-views-manager"` while the drawer is open. Executives have no third column and no manager in the DOM. Create/edit form chrome is in [2026-09-01-ticket-views-manager-ux-design.md](./2026-09-01-ticket-views-manager-ux-design.md).

Loading uses a flush two-pane skeleton (`(views)/loading.tsx`); the skeleton left rail is xl-only (phone shows the table pane). Empty stays in the table. The route `error.tsx` is a standalone dashed alert (same pattern as ticket detail), not inside the two-pane shell.

## Table chrome

`TicketTable variant="views"` columns: selection, Ticket, Subject / Requester, Client, Status, Priority, Assignee, **Requested**, Last activity, SLA. Status uses solid `TicketChromeBadge` + `statusBadgeTone`. Priority uses an outlined rounded-full `ViewsPriorityBadge` + `priorityBadgeTone` (border + tinted fill + colored text, not solid white-on-color) so it does not match status. SLA uses the same outlined pill family (`ViewsSlaBadge` + `slaBadgeTone`); breach is a stronger danger tint, not a hollow rectangle. Requested is `Ticket.createdAt` in `Asia/Dhaka` (same clock as Last activity). Noise rows (`actionable === false`) also show a **Noise** badge next to status. Tags and Followers stay off the list; bulk still adds/removes tags, and `ticketListInclude.followers` still feeds `canOpen`. Support Desk keeps translucent `StatusBadge` / `PriorityBadge`. Unread inbound stays a blue dot. Selected rows use the desk light-blue fill.

## Testing

- Unit: `tests/unit/workspace-shell-layout.test.ts` (flush shell, `isTicketViewsPath`, selected rail fill, `TicketChromeBadge`, `ViewsPriorityBadge`, `ViewsSlaBadge`, Requested column, `xl:w-[28rem]` manager, operator-facing create form)
- E2E: `tests/e2e/ticket-views.spec.ts` (Admin Manage drawer, executive has no `#ticket-views-manager`, Requested column, no Tags/Followers columns)

## Out of scope

Support Desk layout, session tabs on Views, personal views, SLA-breach conditions, a workstream field on Manage, changing query/role/bulk contracts. Workstream listing is in [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md).
