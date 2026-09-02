# TUUO CS Ops Zendesk Ticket Tabs Design

Date: 2026-08-31  
Last updated: 2026-08-31  
Status: Approved, shipped  

Related: [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md), [2026-08-31-ticket-number-serials-design.md](./2026-08-31-ticket-number-serials-design.md). This file wins for **session tabs**. Three-pane layout, followers, Submit as, Closed-is-final, and six statuses stay as already shipped. Tabs display the stored `Ticket.number` (`#S-` / `#D-`).

## Goal

Make the ticket workspace tab strip scannable and attached to the TUUO header: client name then status on the first line, ticket number and subject on the second. Tabs fill the header height. Opening a ticket from a list or from **Add** should feel immediate. On ticket detail the header left slot is the session tabs (not the page kicker); the `h1` stays `#number` for assistive tech (`sr-only`).

## Layout

TUUO header and sidebar stay. On ticket detail, `TicketHeaderTabBridge` still registers the live ticket so the header `h1` is `#number` (visually hidden). Session tabs render in `app-shell.tsx` (`TicketWorkspaceTabs`) and fill the full `h-16` header (`items-stretch`, `h-full`) so the selected tab joins the full-bleed ticket body. The three panes sit flush under the header with no tab strip on the workspace card.

### Tab strip

- Ticket detail uses `isTicketDetailPath`: header `items-stretch`, solid `bg-background`, no bottom border, **no left padding** so the first tab sits flush to the sidebar; tabs fill the `h-16` header. Main has no page padding; the workspace card is `h-[calc(100dvh-var(--header))]` and full-bleed (`bg-surface`). **More on this ticket** keeps `p-4 sm:p-5`. Other routes keep the kicker + title header and `p-4 sm:p-5` main padding.
- Inactive tabs match the header bar (`var(--background)`), with no gap and no inset ring. A hairline sits between two inactive neighbors (never against the selected tab). Hover is a 4% text mix on that same bar color. Top corners are square (`border-radius: 0`). The **selected** tab is `bg-surface` for the full header height, lifts with `box-shadow: 0 -2px 12px`, and uses Chrome scooped corners at the **bottom** (`.ticket-session-tab-selected::before/::after`) so it is one piece with the ticket body. Background-color and shadow transition in 160ms. No accent bar on the tab. Solid status chips stay on every tab.
- Tabs share the strip like Chrome: each tab is `flex: 1 1 8rem` with `max-width: 18rem` and `min-width: 0`. Few tabs stay at the preferred width with unused space after **Add**. Many tabs shrink together so the strip never needs a horizontal scrollbar. Client name and subject truncate on the tab face (`overflow: hidden` on the link, not the tab, so scooped corners stay visible). `#number` stays `nowrap` and may clip when the tab is very narrow. **Add** (`+ Add` text, not icon-only) sits immediately after the last tab (`self-center`, shrink-0) inside a `max-w-full` group, then unused header space, then search / bell / Time zones / identity. `aria-label` stays `Add ticket tab`. It still opens a picker of tickets the actor may view (not create).
- Each tab is two lines (`py-2.5 pl-3.5 pr-8`, `gap-1` between lines):
  1. A **blue unread dot** when `unreadInbound` is true and the tab is not active, then the **client name** as the primary line (`ticketTabPartyName`; **No client** if neither; truncated), then the compact **solid status badge**.
  2. **`#number`** (`font-mono`, nowrap; full id in the accessible name) then the **subject** in smaller muted text (truncated; full subject on native `title` hover). When the tab is very narrow the number may clip with the face overflow.
- Close (`x`) top-right. Extra face padding (`pr-8`) keeps the status chip off the close control. Do not render the client as a pill/tag.
- The URL is the ticket in view. Other tabs stay in `sessionStorage` only. First paint is the current ticket alone so SSR matches hydration; stored tabs merge after mount.
- Background tabs poll `GET /api/tickets/unread?ids=` about every 10s so a new inbound on a parked tab gets a dot without a full reload. The active tab is always treated as read (`markTicketRead` on detail load).

## Status badge colors

Solid fill, white (or near-white) label. Distinct from the current translucent desk-table pills.

| Status | UI | Fill |
|--------|----|------|
| `NEW` | New | Orange |
| `OPEN` | Open | Red |
| `PENDING_CUSTOMER` | Pending | Blue |
| `ON_HOLD` | On hold | Gray |
| `RESOLVED` | Solved | Green |
| `CLOSED` | Closed | Dark gray / black |

Domain helper: `statusBadgeTone(status)` in `lib/tickets/domain/status-tone.ts`, rendered with `TicketChromeBadge`. Desk tables keep translucent `StatusBadge` / `PriorityBadge` (out of scope). `statusTabTone` is unused leftover from the previous two-line tab chrome.

`ticketTabPartyName({ clientName, requesterName })` returns client, else requester, else null.

## Session tab data

`TicketWorkspaceTab` keeps `subject` on the tab face (line 2) and `requesterName`. `clientName` stays the linked account only. Pure model: `lib/tickets/domain/ticket-session-tabs.ts`. Persistence and header registration: `lib/tickets/domain/ticket-session-tabs-store.ts` (`createMemoryTicketTabStore`, `createSessionStorageTicketTabStore`, `createMemoryHeaderTabStore`).

`TICKET_SESSION_TABS_KEY` is `tuuo.ticket-tabs.v3`. `parseTicketWorkspaceTabs` requires `id`, `number`, `status`, and a non-empty `subject`. `ticketTabFromRow` / `TicketOpenLink` pass subject, status, client, requester, and `unreadInbound` from the list row on **pointer down**. The live ticket on the detail page always passes `unreadInbound: false`.

`parseTicketWorkspaceTabs` reads `unreadInbound` (missing or not `true` → false). Keep `TICKET_SESSION_TABS_KEY` at `tuuo.ticket-tabs.v3`.

`TicketHeaderTabBridge` in `ticket-workspace-shell.tsx` registers the live ticket. On ticket detail, `AppShell` replaces the kicker + title with `TicketWorkspaceTabs` (`h1` is `#number` and `sr-only`). Stored tabs are read with `useSyncExternalStore` (`getTicketWorkspaceTabsServerSnapshot` is `[]`) so SSR and hydration are the current ticket only. `sessionStorage` applies after hydration. Do not read `window` or `sessionStorage` during `useState` init or render.

## Smooth open

- Keep writing the tab on `pointerDown` (`rememberTicketTab`) before navigation.
- Next.js `Link` prefetch stays on (hover and viewport). Do not add a client-side ticket body cache.
- After the active id changes, scroll that tab into view (`inline: "nearest"`).
- Closing the active tab still goes to the last remaining tab, or `/workspace/tickets` when none remain.

## Loading, empty, error

- **+ Add** picker: loading, “type at least two characters”, no matches, and search failure stay as today.
- Tab strip with one ticket: no empty state; the current ticket always has a tab.

## Tests

- Unit: `parseTicketWorkspaceTabs` keeps subject + requester; rejects rows without subject; `ticketTabPartyName` prefers client over requester; `statusBadgeTone` is unique per status and maps New→orange, Open→red.
- Unit: `ticketTabFromRow` copies subject and requester from a list row.
- Unit: session tab strip uses `useSyncExternalStore` with an empty server snapshot (no `sessionStorage` on first paint) in `tests/unit/workspace-shell-layout.test.ts`. Tabs live in the TUUO header on ticket detail (`TicketWorkspaceTabs` in `app-shell.tsx`; `TicketHeaderTabBridge` stays in `ticket-workspace-shell.tsx`) and include `ticketTabPartyName`, `{tab.subject}`, and a visible **Add** label (no `.ticket-session-tab-party` pill). The **Add** control is beside the last tab. The strip has no `overflow-x-auto` / `w-max`; CSS uses `flex: 1 1 8rem`, `min-width: 0`, `max-width: 18rem`, and `var(--background)` for inactive fills (same as the header bar).
- Unit: `ticketTabFromRow` copies unread inbound from a list row; parse keeps `unreadInbound: true`.
- E2E: ticket detail has no “Ticket context” region (the Zendesk icon strip is a **navigation** of that name, not a region); the session tab’s accessible name includes the subject, status, the ticket number (`#S-` for new support tickets), and the client name; the page `h1` is `#number`; the conversation heading is the subject and the line under it includes Via; the header shows solid status and priority badges; **Minimize reply** / **Expand reply** collapse the composer.

## Out of scope

Desk/table status pills, Play mode, Release reverting Open → New, three-pane or composer changes.
