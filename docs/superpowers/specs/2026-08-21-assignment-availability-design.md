# TUUO CS Ops Assignment, Ticket Management, and availability

Date: 2026-08-21  
Last updated: 2026-09-02  
Status: Shipped

Related: [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md), [2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md), [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md), [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md), [2026-08-31-assignment-workspace-chrome-design.md](./2026-08-31-assignment-workspace-chrome-design.md), [2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md) (Support Desk page contract; implemented), [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md) (executive Release reason, Claim rail, Views Claim/Release Admin-only), [2026-09-02-portal-mail-workspace-design.md](./2026-09-02-portal-mail-workspace-design.md) (Support Desk / Views workstreams; auto-assign stays client-support), [2026-09-02-shift-boundary-attendance-design.md](./2026-09-02-shift-boundary-attendance-design.md) (Online vs Idle at shift edges; auto-assign may include running overtime). Product language: [CONTEXT.md](../../../CONTEXT.md).

Ticket Management Views data, query, and roles are specified in [2026-08-29-ticket-views-design.md](./2026-08-29-ticket-views-design.md). Layout is specified in [2026-08-31-ticket-views-workspace-chrome-design.md](./2026-08-31-ticket-views-workspace-chrome-design.md). Where those disagree with this file, they win for `/workspace/tickets`.

This spec restores Assignment and Ticket Management as real pages, adds Present-gated **Online / Busy / On Break**, and auto-assigns queued **client-support** Work tickets to Online executives. Support Desk stays the email inbox (reply, notes, Mine). This supersedes the Support Desk rules â€œnever auto-assignâ€ and â€œAdmin assigns inline on Unassignedâ€.

## Implementation status (2026-08-22)

Shipped: Assignment kanban, Ticket Management ops list, header availability, `AvailabilityInterval`, `TicketAssignment.source`, least-loaded full-drain auto-assign on Present / Online on a running assigned shift **or running overtime for that shift** (not ingest, not Idle), auto-assign load cap of 10, priority-first queue pick, Admin assign to Present (Online / Busy / On Break), attendance Break / Busy columns, Working minus break.

Leftover (not this spec): BullMQ, object store / antivirus, RLS. Dual Gmail OAuth/watch, ticket presence banners, advisory AI Insert / Regenerate, and Client internal name on ticket detail shipped separately. Apply the availability migration on the office database (`pnpm db:migrate`) if Postgres is behind PGlite tests.

## Goal

Admin dispatches from a queue board. Online executives on a running assigned shift, or with overtime running for that shift, receive **client-support** Work tickets automatically until they hold 10 assigned work tickets. Idle leftovers, Busy, and On Break do not auto-receive. Admin may drag or assign queued tickets onto any Present executive (Online, Busy, or On Break). Executives set their own status after Present. Ticket Management is the ops table, not a second inbox.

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
| `/workspace/support-desk` | both | Shift Play ([2026-09-01-support-desk-shift-play-design.md](./2026-09-01-support-desk-shift-play-design.md)). Unassigned is a Claim-first queue peek; assign-other stays on Assignment. |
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

Queue = `actionable=true`, no `TicketAssignment`, status not `CLOSED`. Membership is mixed Client and Portal mail. The Queue column Client / Portal switch is display-only ([chrome spec](./2026-08-31-assignment-workspace-chrome-design.md)). Auto-assign (`drainQueue`) drains `CLIENT_SUPPORT` only until the order intake hub exists, so Present / Online does not fill the 10-ticket cap with portal tickets. Portal stays in Assignment Queue and the Support Desk Portal tab for Claim or Admin dispatch. Admin assign and the Assignment Queue still include both streams.

Drain when: Present (default Online); status changes to Online. Ingest does not drain — a ticket that arrives while someone is already Online stays in Queue until the next clock-in or go-Online.

Pick among Present **Online** executives whose assigned shift is running **or who have overtime running for that shift** (not Idle, Busy, or On Break) and who hold fewer than **10** actionable non-closed assigned tickets (`AUTO_ASSIGN_LOAD_CAP`). Fewest such tickets; tie = longest current Online interval; then name. Full drain. Pick the next queued **client-support** ticket by priority (Critical, High, Medium, Low) then oldest `createdAt`. If nobody is Online on a running shift or overtime, or every such executive is at 10, tickets stay in Queue. Noise is never auto-assigned. Admin assign, Claim, and Take ignore the cap.

Manual `assignTicket` remains Admin-only. Ticket must be in Queue. Assignee must be Present (Online, Busy, or On Break). Reject Absent, signed-off, inactive, Admin, already assigned. Person-to-person drag on the board is reassign via `setTicketAssignee`, not `assignTicket`. `reassignTicket` (already assigned → another executive) has no Present check — handover escape hatch when nobody is rostered or a batch is stuck. Assignment board UI still only offers Present people.

`TicketAssignment.source` has since grown `SELF` (Take, both roles — see [2026-08-26-zendesk-desk-dashboard-design.md](./2026-08-26-zendesk-desk-dashboard-design.md)) and `HANDOVER` (incoming **Accept** — see [2026-08-23-shift-ticket-handover-design.md](./2026-08-23-shift-ticket-handover-design.md)). Auto audit `TICKET_ASSIGNED` uses the assignee as actor and `details.source: "AUTO"`. Availability audit `AVAILABILITY_CHANGED` stores status only (no secrets).

"No unassign" no longer holds: `releaseTicket` returns an assigned ticket to the Queue for its current owner or any Admin, cancels that ticket's `PENDING` handovers, audits `TICKET_RELEASED`, and notifies the previous owner when an Admin released it. A CS executive must pass a release reason (`TicketRelease`); Admin Release is one-click. Support Desk exposes single-ticket Release on a Play card; Views bulk Claim/Release is Admin-only ([2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md)). Ticket detail Admin Release is Unassigned on the assignee dropdown ([2026-08-31-zendesk-ticket-workspace-design.md](./2026-08-31-zendesk-ticket-workspace-design.md)). Assignment has no Release button; dragging an assigned ticket onto Queue unassigns it (Admin `setTicketAssignee` / `releaseTicket`, no reason).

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

- Unit: picker (least-loaded, ties, none Online, skip at cap 10); priority-first queue pick; break/busy sums; worked hours minus break; live open break.
- Integration: Present → Online + drain; Busy blocks auto; Idle leftover after shift end stays out of the pool unless overtime is running for that shift; Admin assign to On Break and Online; Absent rejected; cap 10 then Admin assign and Claim still work; priority-first drain; older portal stays queued while client-support auto-assigns; ingest while Online stays queued; Sign off leaves pool and keeps tickets; auto Sign off dumps tickets; executive cannot assign.
- E2E: Admin Assignment heading (no Support Desk redirect); nav Assignment + Ticket Management; executive Ticket Management, no Assignment, assignment URL forbidden; status control after Present, not for Admin.

`pnpm release:check` must pass.

## Out of scope

Ticket presence banners, round-robin, Admin availability, Idle tracking, Assigned Task page. Unassign and reassign were out of scope here and shipped later as `releaseTicket` and `reassignTicket`; presence banners and Idle also shipped separately. Auto-assign load cap of 10 shipped on this spec.

