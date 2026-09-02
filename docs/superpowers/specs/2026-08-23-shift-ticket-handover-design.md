# Shift ticket handover — design spec

Date: 2026-08-23  
Last updated: 2026-09-02  
Status: Implemented  
Related: Phase 5 program, attendance clock, assignment board, roster Now badge, [2026-08-31-handover-workspace-chrome-design.md](./2026-08-31-handover-workspace-chrome-design.md) (authoritative for `/workspace/handover` chrome), [2026-09-02-shift-boundary-attendance-design.md](./2026-09-02-shift-boundary-attendance-design.md) (30-minute auto Sign off skips this block)

## Problem

CS executives currently own tickets via `TicketAssignment` (create-once). Sign-off only warns when `countAssignedWorkTickets` > 0; tickets stay on Mine after the executive leaves. Manual SOPs (`team_sops.html` SOP 04) require a WhatsApp ack from the incoming shift. CS Ops has no structured handover, no reassign API, and `/workspace/assignment` is ADMIN-only.

## Decisions (locked)

1. **Manual Sign-off is blocked** until the executive has zero assigned **actionable** tickets that are not `CLOSED`, **and** zero `PENDING` handovers they submitted. Auto Sign off skips this block, returns leftover tickets to the Queue (`TicketRelease.cause` `AUTO_SIGN_OFF`), and cancels pending handovers that reference those tickets ([shift-boundary attendance](./2026-09-02-shift-boundary-attendance-design.md)).
2. **RESOLVED still blocks sign-off.** Close the ticket or hand it off; resolved is not done.
3. **Handover is not complete until the incoming executive Accepts.** Submit creates `PENDING`. Tickets stay assigned to the outgoing executive until Accept.
4. **Recipients** are every **ACTIVE** CS executive except the sender. The compose dropdown lists each person with their published shift tag (Current, then Next, then Previous, then any other published slot today or last night — same ranking as Assignment **All**). Unrostered executives appear without a tag and can still receive a handover. Prefer Present only as a label; do not hide anyone.
5. **Decline** returns ownership to the sender (tickets never left). Sign-off stays blocked.
6. **No client email** from handover. Notifications are in-app only.
7. **Do not** put the primary flow on Assignment board. Executives cannot open `/workspace/assignment`.

## Domain

### Open work (blocks sign-off)

```
blocksSignOff(user) =
  EXISTS TicketAssignment
    WHERE assigneeId = user
      AND ticket.actionable = true
      AND ticket.status != CLOSED
  OR
  EXISTS TicketHandover
    WHERE fromUserId = user
      AND status = PENDING
```

Same ticket filter as `countAssignedWorkTickets` in `lib/tickets/server/assignment-service.ts`.

### Incoming shift

Use `liveShiftWindows` from `lib/roster/domain/shift-clock.ts` (same live set as roster **Now** and Assignment). Extra overlapping types are included; do not take the first running match.

At clock `now` in `Asia/Dhaka`:

1. **Current** = every shift covering the clock (start inclusive, end exclusive; Night wraps).
2. **Incoming** = unique non-running shifts that start at or after now and at or before the earliest current-end that has a successor (`liveShiftWindows().next`). Extra types that start mid-shift are included with that handoff; still-running extras stay on Current. Shift tags on the recipient list use Current, then Next, then Previous, then any other published slot today or last night.
3. Recipients are every `User.role = CS_EXECUTIVE`, `accountStatus = ACTIVE`, excluding the outgoing user — not limited to the next window.
4. Create stores the recipient’s tagged published `shiftId` / `workDate` when they have one. If they are unrostered, store the next live window, else the current window.
5. If the list is empty, handover submit is disabled; show “No other executives to hand over to.”

### Lifecycle

```
OUTGOING selects tickets + recipient + summary
  → TicketHandover PENDING
  → tickets remain on outgoing
  → notify incoming (HANDOVER_RECEIVED)

INCOMING Accept
  → status ACCEPTED, acceptedAt set
  → for each item: update TicketAssignment.assigneeId = toUserId, source = HANDOVER
  → audit TICKET_HANDED_OVER
  → notify outgoing (HANDOVER_ACCEPTED)
  → outgoing may sign off if blocksSignOff is now false

INCOMING Decline (reason required)
  → status DECLINED
  → tickets unchanged (still on outgoing)
  → notify outgoing (HANDOVER_DECLINED)

OUTGOING Cancel (only PENDING)
  → status CANCELLED
  → tickets unchanged
```

Outgoing cannot sign off while any of their handovers are `PENDING`, even if they handed “all” tickets — because ownership has not transferred yet.

### Who can do what

| Action | Actor |
|--------|--------|
| Create handover | `CS_EXECUTIVE` (own assigned tickets only) |
| Accept / decline | `CS_EXECUTIVE` who is `toUserId` |
| Cancel | `fromUserId` while PENDING |
| Admin view / force-assign stuck tickets | `ADMIN` via existing Assignment board **after** cancel/decline, or later admin override (v1: admin uses Assignment only for unassigned; if tickets still assigned to outgoing, admin needs `reassignTicket` — include admin reassign in handover service) |

**Release also cancels a batch:** `releaseTicket` (owner or Admin — Support Desk Play card, Admin Views bulk, Admin Unassigned on ticket detail, or Admin drop onto Assignment Queue) returns a ticket to the Queue and cancels every `PENDING` handover that contains it, so a batch never points at unowned work. Because sign-off is blocked by `PENDING` sent handovers, releasing the last handed-over ticket can unblock the sender's sign-off.

**Admin reassign (required for stuck work):** `reassignTicket(prisma, { ticketId, assigneeId, actor })` allowed for ADMIN only. Must cancel any PENDING handover items for that ticket first (or reject if a PENDING handover includes it). Source `ADMIN`. This is the escape hatch when nobody is rostered or a handover is stuck; it has no Present check.

## Data model

Add to `prisma/schema.prisma`:

```prisma
enum TicketHandoverStatus {
  PENDING
  ACCEPTED
  DECLINED
  CANCELLED
}

enum TicketAssignmentSource {
  AUTO
  ADMIN
  SELF
  HANDOVER
}

model TicketHandover {
  id            String               @id @default(cuid())
  fromUserId    String
  toUserId      String
  shiftId       String
  workDate      DateTime             @db.Date
  status        TicketHandoverStatus @default(PENDING)
  summary       String               @default("")
  declineReason String               @default("")
  createdAt     DateTime             @default(now())
  acceptedAt    DateTime?
  fromUser      User                 @relation("HandoverFrom", fields: [fromUserId], references: [id], onDelete: Restrict)
  toUser        User                 @relation("HandoverTo", fields: [toUserId], references: [id], onDelete: Restrict)
  shift         Shift                @relation(fields: [shiftId], references: [id], onDelete: Restrict)
  items         TicketHandoverItem[]

  @@index([fromUserId, status])
  @@index([toUserId, status])
}

model TicketHandoverItem {
  id         String         @id @default(cuid())
  handoverId String
  ticketId   String
  handover   TicketHandover @relation(fields: [handoverId], references: [id], onDelete: Cascade)
  ticket     Ticket         @relation(fields: [ticketId], references: [id], onDelete: Cascade)

  @@unique([handoverId, ticketId])
  @@index([ticketId])
}
```

Wire `User` relations `handoversFrom` / `handoversTo`, `Shift.handovers`, `Ticket.handoverItems`.

A ticket may appear in at most **one PENDING** handover at a time.

## UI

Chrome (flush shell, chips, panes, footer, badges) is [2026-08-31-handover-workspace-chrome-design.md](./2026-08-31-handover-workspace-chrome-design.md). Domain on `/workspace/handover` stays:

### `/workspace/handover` — both roles

- **Outgoing:** list of open assigned work tickets (checkboxes, default all selected), employee recipient select (every active CS executive except the sender; published shift tag when rostered, none when unrostered), structured summary fields concatenated into `summary`:
  - Completed this shift
  - Still needs action
  - Urgent / at risk
  - Client commitments
- Submit disabled if no tickets, no recipient, or summary empty.
- List of sent batches with “Waiting for acknowledgment” and Cancel on `PENDING`.

- **Incoming:** `PENDING` batches to me. Ticket preview (number, subject, status, client due). Accept / Decline. Decline requires reason. Default tab is Incoming when any pending batch is addressed to the actor.

- **Admin:** today's PENDING/ACCEPTED/DECLINED batches as a full-width table (tickets hidden until a row is expanded) + toolbar **Open Assignment**. Can cancel a PENDING handover and then reassign.

Loading / empty / error / pending-button on every action.

### Sign-off (`app/components/header-identity.tsx`)

Replace warn-only copy. If `blocksSignOff`:

- Dialog title: **Cannot sign off**
- Body: You still have N open tickets and/or a handover waiting for acknowledgment.
- Primary: **Open handover** → `/workspace/handover`
- No Sign off button enabled.

If `blocksSignOff` is false, Sign off works as today.

`signOff` in `lib/attendance/server/attendance-service.ts` **must throw** `ATTENDANCE_ERRORS.OPEN_WORK` even if the UI is bypassed.

### Support Desk

Banner for executives with `blocksSignOff` near end of shift is optional v1; header gate is required.

### Notifications

Use `notifyUser` + new keys in `lib/notifications/domain/dedupe-keys.ts`:

- `handoverReceivedKey(handoverId)`
- `handoverAcceptedKey(handoverId)`
- `handoverDeclinedKey(handoverId)`

## Non-goals (v1)

- Auto-handover at shift end without human submit
- WhatsApp / Gmail handover messages
- Drag-drop on Assignment board
- Persisting SOP wizard completion
- Splitting CS vs “file handler” roles
