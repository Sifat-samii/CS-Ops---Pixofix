# TUUO CS Ops Assignment Workspace Chrome Design

Date: 2026-08-31
Last updated: 2026-09-02
Status: Implemented

Related: [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md) (assign rules, auto-assign, availability — still authoritative for domain), [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md) and [2026-08-31-handover-workspace-chrome-design.md](./2026-08-31-handover-workspace-chrome-design.md) (visual family). This file is authoritative for `/workspace/assignment` chrome, shift tabs, Queue mailbox switch, and board column membership. Assign / reassign eligibility stays as in the 2026-08-21 spec.

## Goal

Make Assignment look and flow like Ticket Management and ticket detail: a flush, viewport-capped dispatcher kanban with compact type, presence on column headers, and one assign control — not a padded grid of forms. Admin still dispatches queued work by dragging onto Present executives (Online, Busy, or On Break), and returns assigned tickets to the queue by dragging them onto Queue.

## Layout

TUUO sidebar and header stay. Assignment keeps the normal header (kicker Workspace / title Assignment, header border). It does **not** use session tabs or the ticket-detail header. `AppShell` drops main padding on this path (`isAssignmentPath`) the same way it does for Views.

The workspace is full-bleed under the header: `h-[calc(100dvh-var(--header))]`, `border-b border-border bg-surface`, the same outer shadow as `TicketWorkspaceShell`. Grid: `grid-rows-[auto_minmax(0,1fr)_auto]`.

- **Toolbar:** One strip under the TUUO header. GET shift tabs on the left; `{n} waiting` on the right. No in-page **Assignment** heading — the shell title already says that.
- **Board:** Horizontal scroller. Sticky **Queue** on the left (`sticky left-0 z-10`, `w-[18rem]`, right divider). Then one column per matching executive. Phone keeps horizontal scroll. Columns are rail panes (border-r, compact padding), not `ui-panel` cards.
- **Footer:** Always a strip (`border-t`) so the board does not jump. Idle copy: select a ticket or drag it onto a Present executive (Online, Busy, or On Break), or drag an assigned ticket back to Queue. With a selection: one compact Assign or Reassign control (`AssignTicketForm` / `ReassignTicketForm`), listing Present people on the visible board.

Loading uses a flush skeleton (`app/(protected)/workspace/assignment/loading.tsx`). Empty and error stay in the board / footer region. Poll ≤ 5s stays (`DeskRefresh`).

## Shift tabs

Query `shift` is `current` | `next` | `previous` | `all`. Default **current** (missing or unknown values). Tabs are GET links to `/workspace/assignment?shift=…`. They sit flush on the toolbar as an underline tab strip (short labels Current / Next / Previous / All; accessible names stay Current shift / Next shift / Previous shift / All). The selected tab is `font-semibold text-text-primary` with a 2px accent underline that meets the toolbar rule (`-mb-px border-b-2 border-accent`) — not a pill, ring, or Views-rail inset bar. Nav label: Shift.

`Asia/Dhaka` clock via `liveShiftWindows` in `lib/roster/domain/shift-clock.ts` (same live set as roster **Now**). Current = **every** published shift covering the clock, not the first match. Next = unique non-running shifts that start at or after now and at or before the earliest current-end that has a successor (extra types that start mid-shift are included with that handoff; still-running extras stay on Current; fallback is the soonest future start). Previous is the symmetric window from the latest current-start that has a predecessor through now. Work dates follow `liveShiftWindows` (overnight previous is the start date; next wraps to tomorrow when its start has already passed).

- **Current / Next / Previous:** columns are CS executives with a **published** `RosterSlot` on **any** window in that live set, whether or not they are Present, ordered by that shift’s start time then name. Inactive accounts stay out. Queue membership is unchanged (all unassigned actionable non-Closed tickets, Client and Portal mixed).
- **All:** columns are every CS executive on the board (active, plus inactive people who still hold assigned tickets), ordered by published shift start time then name; people with no slot on today or last night sit last. Presence does not hide a column. Drop and footer Assign/Reassign stay Present (Online / Busy / On Break). Queue also accepts assigned cards and unassigns them.

If no shift is running, Current / Next / Previous show no people (queue still shows). Empty people copy: No executives rostered on this shift. All empty copy: No executives to show.

## Queue mailbox tabs

Queue membership stays mixed. The Queue **column** shows a compact Client / Portal segmented switch (`queuedTicketsForMailbox` in `lib/tickets/domain/assignment-queue.ts`) so Admin can switch which mailbox they are dispatching — not a second underline tab strip (those stay on the shift toolbar). Default is **Client**. Accessible names are **Client mail** / **Portal mail**; visible labels are **Client** / **Portal** with a count badge on each segment. The Queue header badge and the toolbar `{n} waiting` stay the **combined** queue length.

The whole Queue column remains one drop target. Drop still unassigns. After an unassign, the tab switches to that ticket’s mailbox (`queueMailboxTabAfterUnassign`) so the card does not disappear. Empty copy is **No client mail waiting.** / **No portal mail waiting.** Executive columns stay mixed. Auto-assign (`drainQueue`) drains `CLIENT_SUPPORT` only; portal tickets stay in this Queue for Admin dispatch until the order hub exists. The tab is client state (resets to Client on reload); it is not a URL query.

## Columns and cards

Column header: `PresenceAvatar` + name, a compact outlined shift tag (`TicketChromeBadge` + `shiftBadgeTone`, roster Morning/Evening/Night/extra colors) when the executive has a published slot on the visible live windows, employee id, presence/status label and assigned count. **All** tags Current, then Next, then Previous, then any other published slot on today or last night’s overnight date. Omit the tag when they are not rostered on those dates. Server: `listAssignmentBoard` fills `AssignmentColumn.shiftId` / `shiftName` from published `RosterSlot`s and applies `sortAssignmentColumns` (`lib/tickets/domain/assignment-shift.ts`) so every tab is ordered by that shift’s start time then name (people with no slot sit last). Online, Busy, and On Break are droppable. Queue is droppable for assigned tickets and returns them to unassigned. Absent, Idle, Offline, Disabled, and signed-off columns are **source-only**: drag tickets off them; drops onto them are ignored.

Cards: ticket number and subject are `TicketOpenLink`s so Admin can open any ticket from the board. Number shows as `#S-1` / `#D-6` (`ticketNumberLabel`). Client name (`clientName`, or **No client**), solid status and outlined priority badges on the top right (`TicketChromeBadge` + `statusBadgeTone` / `priorityBadgeTone`), mailbox label, Auto / Manual / Self / Handover chip. No per-card forms.

Select a card (`aria-selected`, Views selected fill) by clicking chrome that is not a ticket link (status, client, mailbox). The number and subject links open `/workspace/tickets/[ticketId]` (stop propagation so a click does not also select). Drag is optimistic: the card leaves its column immediately (`useOptimistic` + `moveAssignmentCard`) and `setTicketAssigneeAction` runs inside `startTransition` (empty assignee unassigns onto Queue). `DeskRefresh` pauses while a drag or pending move is in flight so a poll does not snap the card back. The source fade (`opacity-40`) is deferred until after dragstart so Chrome does not cancel the gesture. A droppable column highlights and shows **Drop to assign**; Queue shows **Drop to unassign**. The arriving card uses `assignment-card-enter`. Drop onto a non-droppable column does nothing. Eligible dropdown targets stay Present (Online, Busy, or On Break).

Server `assignTicket` accepts Present executives (Online, Busy, or On Break). Auto-assign stays Online-only on a running assigned shift **or running overtime for that shift** (not Idle), `CLIENT_SUPPORT` only, with a 10-ticket cap and priority-first queue order. Reassign stays Admin-to-executive; the UI only offers Present people. Server `reassignTicket` has no Present check (handover escape hatch).

## Out of scope

Support Desk, Ticket Views query/bulk contracts, a Release button on this board (drop onto Queue unassigns), assigning onto people who are not Present, Client / Portal tabs on executive columns, order-desk hub, session tabs on Assignment.
