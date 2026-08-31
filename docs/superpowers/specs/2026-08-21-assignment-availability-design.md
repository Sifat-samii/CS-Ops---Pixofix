# TUUO CS Ops Assignment, Ticket Management, and availability

Date: 2026-08-21  
Last updated: 2026-09-01  
Status: Shipped

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md), [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md), [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md), [2026-08-31-assignment-workspace-chrome-design.md](./2026-08-31-assignment-workspace-chrome-design.md), [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) (Support Desk page contract; not yet implemented). Product language: [CONTEXT.md](../../../CONTEXT.md).

Ticket Management Views data, query, and roles are specified in [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md). Layout is specified in [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md). Where those disagree with this file, they win for `/workspace/tickets`.

This spec restores Assignment and Ticket Management as real pages, adds Present-gated **Online / Busy / On Break**, and auto-assigns queued Work tickets to Online executives. Support Desk stays the email inbox (reply, notes, Mine). This supersedes the Support Desk rules â€œnever auto-assignâ€ and â€œAdmin assigns inline on Unassignedâ€.

## Implementation status (2026-08-22)

Shipped: Assignment kanban, Ticket Management ops list, header availability, `AvailabilityInterval`, `TicketAssignment.source`, least-loaded full-drain auto-assign on ingest / Present / Online, attendance Break / Busy columns, Working minus break.

Leftover (not this spec): BullMQ, object store / antivirus, RLS. Dual Gmail OAuth/watch, ticket presence banners, advisory AI Insert / Regenerate, and Client internal name on ticket detail shipped separately. Apply the availability migration on the office database (`pnpm db:migrate`) if Postgres is behind PGlite tests.

## Goal

Admin dispatches from a queue board. Online executives receive Work tickets automatically. Busy and On Break do not. Admin may drag queued tickets only onto Busy or On Break. Executives set their own status after Present. Ticket Management is the ops table, not a second inbox.

## Roles and access

- `/workspace/assignment` stays `ADMIN` only. `requireRole(["ADMIN"])`. Hiding the nav item is not authorization. Executives hitting the URL still go to `/workspace/support-desk?notice=forbidden`.
- `/workspace/tickets` is both roles. Listing, counts, and executive assignment scoping follow the Views spec (`v` slug, `listTicketsForView`); `assertTicketAccess` still gates detail.
- `/workspace/assigned-task` stays redirected to Support Desk Mine and stays out of nav.
- Only `CS_EXECUTIVE` may set availability. Server actions call `requireRole(["CS_EXECUTIVE"])`. Admins have no status dropdown and are never in the auto-assign pool.
- Status exists only after Present and before Sign off.

## Routes and nav

Admin Workspace: Support Desk, Assignment, Ticket Management, Upload/Download.

Executive Workspace: Support Desk, Ticket Management, Upload/Download, Clients.

| Path | Who | Screen |
|------|-----|--------|
| `/workspace/support-desk` | both | Running UI: grouped dashboard ([2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md)). Page contract: [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) (approved, not yet implemented). Unassigned is a queue peek; assign-other stays on Assignment. |
| `/workspace/assignment` | ADMIN | Kanban dispatcher |
| `/workspace/tickets` | both | Views workspace (see [ticket-views spec](./2026-08-29-ticket-views-design.md); chrome in [ticket-views workspace chrome](./2026-08-31-ticket-views-workspace-chrome-design.md)). Row click opens `/workspace/tickets/[ticketId]` when `canOpen` |
| `/workspace/tickets/[ticketId]` | both | Unchanged detail (reply, notes, triage) |
| `/workspace/assigned-task` | CS_EXECUTIVE | Redirect to Support Desk Mine |

## Availability

Copy: **Online**, **Busy**, **On Break**. On Break also shows **Unavailable**.

- Present opens an `ONLINE` interval (default Online).
- Executive may switch Online / Busy / On Break while clocked in.
- Sign off closes the open interval. They leave the pool. Assigned tickets stay assigned.
- Absent, signed-off, leave, and Admin cannot be Online/Busy/On Break.

Header: dropdown between Time zones and the identity chip. Visible only when the clock menu is **Sign off**. Disabled while submitting. Errors stay on the control.

## Auto-assign and Queue

Queue = `actionable=true`, no `TicketAssignment`, status not `CLOSED`.

Drain when: a new actionable unassigned ticket is ingested; Present (default Online); status changes to Online.

Pick among Present Online executives: fewest actionable non-closed assigned tickets; tie = longest current Online interval; then name. Full drain. If nobody is Online, tickets stay in Queue. Noise is never auto-assigned.

Manual `assignTicket` remains Admin-only. Ticket must be in Queue. Assignee must be Present with Busy or On Break. Reject Online, Absent, signed-off, inactive, Admin, already assigned. No person-to-person drag.

`TicketAssignment.source` has since grown `SELF` (Take, both roles — see [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md)) and `HANDOVER` (incoming **Accept** — see [2026-08-23-shift-ticket-handover-design.md](./2026-08-23-shift-ticket-handover-design.md)). Auto audit `TICKET_ASSIGNED` uses the assignee as actor and `details.source: "AUTO"`. Availability audit `AVAILABILITY_CHANGED` stores status only (no secrets).

"No unassign" no longer holds: `releaseTicket` returns an assigned ticket to the Queue for its current owner or any Admin, cancels that ticket's `PENDING` handovers, audits `TICKET_RELEASED`, and notifies the previous owner when an Admin released it. Support Desk and Views expose Release on the bulk bar; ticket detail Admin Release is Unassigned on the assignee dropdown ([2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md)). This kanban exposes no Release control.

## Data model

```
enum AvailabilityStatus {
  ONLINE
  BUSY
  ON_BREAK
}

enum TicketAssignmentSource {
  AUTO
  ADMIN
  SELF     // added with Take
  HANDOVER // added with shift handover Accept
}

model AvailabilityInterval {
  id        String             @id @default(cuid())
  userId    String
  workDate  DateTime           @db.Date
  status    AvailabilityStatus
  startedAt DateTime
  endedAt   DateTime?
  user      User               @relation(...)

  @@index([userId, endedAt])
  @@index([userId, workDate])
}
```

Open row (`endedAt` null) is current status. `TicketAssignment.source` is additive; unique `ticketId` unchanged.

## Assignment kanban

Horizontal board: sticky **Queue**, then one column per matching CS executive. Shift chips and flush chrome: [2026-08-31-assignment-workspace-chrome-design.md](./2026-08-31-assignment-workspace-chrome-design.md).

## Ticket Management

The ops-table UI in this spec was replaced by Views. See [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md).

## Attendance

Day board and history add **Break** and **Busy** duration columns between Idle and Worked Hours (`22m`, `1h 5m`, `8h`, or `â€”`).

- Break = sum of `ON_BREAK` intervals clipped to clock-in..sign-off (live `now` if still on break).
- Busy = same for `BUSY`. Not deducted from anything.
- Worked Hours after sign-off = `(signOff âˆ’ clockIn) âˆ’ break`, floor 0. Blank until sign-off. Idle stays blank.

## Tests

- Unit: picker (least-loaded, ties, none Online); break/busy sums; worked hours minus break; live open break.
- Integration: Present â†’ Online + drain; Busy blocks auto; On Break allows Admin assign; Admin assign to Online rejected; ingest with one Online assigns; ingest with none stays queued; Sign off leaves pool and keeps tickets; executive cannot assign.
- E2E: Admin Assignment heading (no Support Desk redirect); nav Assignment + Ticket Management; executive Ticket Management, no Assignment, assignment URL forbidden; status control after Present, not for Admin.

`pnpm release:check` must pass.

## Out of scope

Ticket presence banners, round-robin, Admin availability, capacity caps, Idle tracking, Assigned Task page. Unassign and reassign were out of scope here and shipped later as `releaseTicket` and `reassignTicket`; presence banners and Idle also shipped separately.

