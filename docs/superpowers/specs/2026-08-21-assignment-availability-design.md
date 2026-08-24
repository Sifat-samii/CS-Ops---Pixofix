# TUUO CS Ops Assignment, Ticket Management, and availability

Date: 2026-08-21  
Last updated: 2026-08-22  
Status: Shipped

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

This spec restores Assignment and Ticket Management as real pages, adds Present-gated **Online / Busy / On Break**, and auto-assigns queued Work tickets to Online executives. Support Desk stays the email inbox (reply, notes, Mine). This supersedes the Support Desk rules â€œnever auto-assignâ€ and â€œAdmin assigns inline on Unassignedâ€.

## Implementation status (2026-08-22)

Shipped: Assignment kanban, Ticket Management ops list, header availability, `AvailabilityInterval`, `TicketAssignment.source`, least-loaded full-drain auto-assign on ingest / Present / Online, attendance Break / Busy columns, Working minus break.

Leftover (not this spec): BullMQ, object store / antivirus, RLS. Dual Gmail OAuth/watch, ticket presence banners, advisory AI Insert / Regenerate, and Client internal name on ticket detail shipped separately. Apply the availability migration on the office database (`pnpm db:migrate`) if Postgres is behind PGlite tests.

## Goal

Admin dispatches from a queue board. Online executives receive Work tickets automatically. Busy and On Break do not. Admin may drag queued tickets only onto Busy or On Break. Executives set their own status after Present. Ticket Management is the ops table, not a second inbox.

## Roles and access

- `/workspace/assignment` stays `ADMIN` only. `requireRole(["ADMIN"])`. Hiding the nav item is not authorization. Executives hitting the URL still go to `/workspace/support-desk?notice=forbidden`.
- `/workspace/tickets` is both roles. Admin sees every ticket. Executive queries stay `view=mine` on the server (`listTicketsForUser` / `assertTicketAccess` unchanged).
- `/workspace/assigned-task` stays redirected to Support Desk Mine and stays out of nav.
- Only `CS_EXECUTIVE` may set availability. Server actions call `requireRole(["CS_EXECUTIVE"])`. Admins have no status dropdown and are never in the auto-assign pool.
- Status exists only after Present and before Sign off.

## Routes and nav

Admin Workspace: Support Desk, Assignment, Ticket Management, Upload/Download.

Executive Workspace: Support Desk, Ticket Management, Upload/Download, Clients.

| Path | Who | Screen |
|------|-----|--------|
| `/workspace/support-desk` | both | Email inbox. Unassigned is a queue peek with a link to Assignment. No inline assign. |
| `/workspace/assignment` | ADMIN | Kanban dispatcher |
| `/workspace/tickets` | both | Ops table. Row click opens `/workspace/tickets/[ticketId]` |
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

Manual `assignTicket` remains Admin-only. Ticket must be in Queue. Assignee must be Present with Busy or On Break. Reject Online, Absent, signed-off, inactive, Admin, already assigned. No unassign. No person-to-person drag.

`TicketAssignment.source` is `AUTO` or `ADMIN`. Auto audit `TICKET_ASSIGNED` uses the assignee as actor and `details.source: "AUTO"`. Availability audit `AVAILABILITY_CHANGED` stores status only (no secrets).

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

Horizontal board: sticky **Queue**, then one column per Present CS executive (name, status pill, assigned count). Cards: number, subject, mailbox, Auto/Manual badge. Native HTML5 drag from Queue only. Drop only onto Busy / On Break. Online columns are not droppable (â€œAssigned automaticallyâ€). Empty queue / empty column copy. Pending drop disabled. Recoverable error. Poll â‰¤ 5s.

## Ticket Management

Reuse `TicketTable` plus search, status, mailbox facet, Work/Noise. No assign controls. Loading / empty / error match Support Desk.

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

Ticket presence banners, round-robin, unassign/reassign between people, Admin availability, capacity caps, Idle tracking, Assigned Task page.

