# TUUO CS Ops Zendesk-Style Desk Dashboard Design

Date: 2026-08-26
Last updated: 2026-09-02
Status: Approved, shipped (grouped dashboard). **Superseded for `/workspace/support-desk`** by [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md). Claim rail, executive Release reason, and Views Claim/Release Admin-only follow [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md). Mixed workstreams and the Claim Client / Portal switch follow [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md). Keep this file as history of the grouped table, counters, chips, and bulk bar.

Related: [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md), [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (current Support Desk / Views workstreams), [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md), [2026-08-23-human-only-client-email-policy.md](./2026-08-23-human-only-client-email-policy.md), [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

## Goal

This file is **shipped history**. The running `/workspace/support-desk` page is Shift Play ([2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md)).

Rebuild `/workspace/support-desk` as the Zendesk-style **desk dashboard**: one screen that answers "what needs me right now", for both roles, without hiding the ticket list behind a second click. `/workspace/tickets` stays the exhaustive filterable Views workspace; the dashboard is the triage surface.

This page is delivered first. The `cs.datadesh` order intake hub is a separate workstream and must not leak into this page.

## Scope of this slice

Shipped:

- `Ticket.workstream` discriminator so client support and order desk can share the ticket engine without sharing a screen
- Role-adaptive shift-operations strip
- Open / Pending / Solved counters and four attention chips
- Status-grouped ticket table with full bulk editing
- Updates feed in the right rail
- Both roles may Take; either the owner or an Admin may Release

Not in this slice: order intake hub, order aggregate, saved views, macros, side conversations, dashboard-level search beyond the existing query box.

## Workstream separation

This section describes the **retired grouped dashboard**. Shift Play and Ticket Views no longer pin `CLIENT_SUPPORT`; see [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md). Auto-assign (`drainQueue`) still drains `CLIENT_SUPPORT` only.

`lib/tickets/domain/workstream.ts` defines `TICKET_WORKSTREAMS = ["CLIENT_SUPPORT", "ORDER_DESK"]` and exports `CLIENT_SUPPORT_WORKSTREAM`. `Ticket.workstream` defaults to `CLIENT_SUPPORT` (migration `20260826010000_ticket_workstream`, plus index `(workstream, actionable, status)`).

`TicketListFilter.workstream` flows into `buildTicketListWhere`, so the list, the counters, the chips and the queue depth all derive from one predicate. The dashboard page pins `workstream: CLIENT_SUPPORT_WORKSTREAM`; an order-desk ticket can never appear on the client dashboard even if someone assigns it.

Ingest, follow-up create, and migration `20260831190000_backfill_ticket_mailbox_serials` write `ORDER_DESK` via `workstreamForMailbox` for cs.datadesh / portal mail. The dashboard still pins `CLIENT_SUPPORT`; there is no order-desk UI hub.

## Roles

`lib/tickets/domain/assignment.ts` `rolesAssignableBySource(source)`:

| Source | Meaning | Allowed assignee roles |
|--------|---------|------------------------|
| `SELF` | Take (the actor assigns themselves) | `ADMIN`, `CS_EXECUTIVE` |
| `AUTO` | least-loaded auto-assign to an Online executive on a running assigned shift (not Idle) | `CS_EXECUTIVE` |
| `ADMIN` | an Admin assigns another person | `CS_EXECUTIVE` |

Consequences:

- `takeTicket` accepts both roles. `takeTicketAction` uses `requireUser()`, not `requireRole(["CS_EXECUTIVE"])`.
- `SELF` additionally requires the assignee to be the acting user (`ASSIGNMENT_ERRORS.SELF_ONLY`), so "self-assign" cannot be used to route work around the Admin-only path.
- `drainQueue` still never auto-assigns an Admin: an Admin is not on a roster and holds no shift capacity.
- Admin `view=mine` is a real view, because an Admin can now own tickets.
- `releaseTicket` returns a ticket to the queue for the current owner or any Admin, cancels that ticket's sent `PENDING` handovers, writes an audit entry, and notifies the previous owner when an Admin did the releasing.

Authorization stays server-side. The bulk bar hides the Admin assign control for executives, but `bulkTicketAction` independently calls `requireRole(["ADMIN"])` for the assign operation. Every other bulk operation runs under `requireUser()` and then through a service that still enforces ownership: `changeTicketStatus` and `updateTicketPriority` call `assertTicketAccess`, `takeTicket` goes through `createTicketAssignment` (queued tickets only, `SELF` must target the actor), and `releaseTicket` demands owner or Admin. An executive therefore cannot bulk-edit a ticket they do not own.

`assertTicketAccess` is unchanged, so the executive Unassigned peek is a **Take-first** view: rows are visible so they can be taken, and the table does not link them (see Grouped table). An executive who reaches the detail URL directly is still denied.

## Data loading

`lib/tickets/server/dashboard.ts`:

- `loadDeskDashboard(prisma, actor, filter)` runs counters, the four attention counts, the SLA-breach candidate set and the notification page in a single `prisma.$transaction`. Every count reuses `buildTicketListWhere` with `status`, `search` and `cursor` stripped, so the numbers describe the current scope rather than the current page.
- SLA breaches cannot be counted in SQL because `evaluateSla` accounts for paused time. The query narrows to tickets whose first-response or resolution deadline is already past — a strict superset of the breached set — and `evaluateSla` filters that in memory.
- `loadDeskOps(prisma, actor, filter)` is role-split: an executive gets `getClockMenuState` plus their incoming handover count; an Admin gets the presence roll-call, queue depth and today's handover batches.

## Shift-operations strip

`app/components/desk-ops-strip.tsx`, labelled `Shift operations`.

Executive ("Your shift"):

| Condition | Chip |
|-----------|------|
| `clockAction === "present"` | warning: not clocked in, with the shift name, pointing at the header profile chip |
| `clockAction === "signOff"` | success: on shift, with the open assigned count |
| `signedOff` / `unavailable` | muted: "Signed off for this shift" / "No shift assigned right now" |
| `blocksSignOff` | warning link to `/workspace/handover` |
| `incomingHandovers > 0` | accent link to `/workspace/handover` |

Admin ("Desk coverage"): queue depth linking to `?view=unassigned`; presence tally by shared indicator (Online / Busy / On Break / Idle / Absent) or "Nobody is on shift right now"; today's handover batch count.

The strip renders nothing when a role produces no chips, so it never leaves an empty band.

The executive clock chip must not reuse the header's "No shift to clock in" copy — a duplicate string breaks header identity assertions.

## Counters and attention chips

Counters map desk status to the Zendesk triple: Open = `NEW`/`OPEN`, Pending = `PENDING_CUSTOMER`/`ON_HOLD`, Solved = `RESOLVED`/`CLOSED`.

Chips: Unassigned (queue depth in scope), Needs first response (`firstRespondedAt` null on live work), SLA breached, Due in 2 hours (`clientDueAt` at or before `now + 2h`, so already-overdue work is included rather than dropped). Unassigned, Needs first response and Due in 2 hours all narrow to live statuses (open plus pending); the SLA-breach candidate query is wider — every status except `CLOSED` — so a `RESOLVED` ticket that missed its clock still shows as breached. Each chip links back into the desk with a scope patch and goes muted at zero rather than disappearing, so the row does not reflow.

## Grouped table

`lib/tickets/domain/desk-groups.ts` defines the groups (New, Open, Pending, On hold, Solved) and `groupTicketsByDeskStatus` drops empty ones. `app/components/desk-ticket-groups.tsx` renders one `TicketTable variant="desk"` per group inside an open `<details>` with a count badge.

A desk row links both the ticket number and the subject to the same ticket. Locators must name the link (`getByRole("link", { name: subject })`), never `getByRole("link")` alone.

`TicketTable` takes an optional `canOpen(row)` predicate; the desk variant renders the number and subject as plain text plus "Take this ticket to open it" when it returns false. `DeskTicketGroups` mirrors `assertTicketAccess` (`role === "ADMIN" || row.assigneeId === viewerId`), so an executive's unassigned peek offers **Take** instead of a link that would answer 404. This is presentation only — `assertTicketAccess` remains the boundary, and an executive who types the detail URL is still denied.

## Bulk editing

Full Zendesk-style bulk edit, not a token subset: per-row checkbox, per-group header checkbox, a "select all shown" control, and a sticky bar (`role="region"`, `aria-label="Bulk actions"`) offering status, priority, Take, Release, and Admin assign.

`bulkTicketAction` in `app/(protected)/tickets/actions.ts`:

- validates with `zod` (1..100 ids, discriminated union on `kind`)
- de-duplicates ids
- applies **per ticket** so one illegal move does not abort the batch
- validates status moves with `canTransition` before calling the service
- returns `{ attempted, succeeded, failed: [{ ticketId, number, reason }] }`

The bulk bar is the Release UI on Support Desk and Views (`bulkTicketAction`). On ticket detail, Admin Release is **Unassigned** in the assignee dropdown (`setTicketAssignee`) — see [2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md). Executives still Release from the bulk bar.

The bar reports "N of M updated" and lists every rejection by ticket number. It stays mounted while a result is pending acknowledgement even after the selection clears, otherwise a successful bulk edit would report nothing.

Failure reasons come from `actionErrorMessage`, which passes a domain message through and masks infrastructure wording. Any enum value put into a thrown message must be lower-cased first (see `statusText`), because a screaming-case token is treated as internal and masked.

## States

Loading: `app/(protected)/workspace/[section]/loading.tsx` mirrors the strip, counters, chips, table and rail so the dashboard does not jump on hydration. Empty: per-scope copy from `emptyCopy(query)`. Error: bulk results render into an `aria-live="polite"` region; controls disable while a transition is pending.

## Human-only client email

Unchanged. Nothing on this page sends mail. Bulk status changes, Take, Release and assign are internal state only. Resolving in bulk does not notify a customer.

## Testing

- Unit: `tests/unit/desk-groups.test.ts`, `tests/unit/ticket-assignment-roles.test.ts`, `tests/unit/ticket-presenters.test.ts`, `tests/unit/action-errors.test.ts`
- Integration: `tests/integration/desk-dashboard.test.ts` (Admin take, Admin-directed assign to an Admin rejected, self-assign to another user rejected, `drainQueue` skips Admins, release audit and notification, Admin `view=mine`, `ORDER_DESK` excluded, counter/chip/feed correctness), `tests/integration/take-ticket.test.ts`
- E2E: `tests/e2e/workspace.spec.ts` Admin dashboard, Admin bulk edit with a reported failure, executive shift context
- `pnpm release:check`
