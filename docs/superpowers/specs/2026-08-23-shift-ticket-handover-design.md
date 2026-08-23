# Shift ticket handover — design spec

Date: 2026-08-23  
Status: Approved for implementation  
Related: Phase 5 program, attendance clock, assignment board, roster Now badge

## Problem

CS executives currently own tickets via `TicketAssignment` (create-once). Sign-off only warns when `countAssignedWorkTickets` > 0; tickets stay on Mine after the executive leaves. Manual SOPs (`team_sops.html` SOP 04) require a WhatsApp ack from the incoming shift. CS Ops has no structured handover, no reassign API, and `/workspace/assignment` is ADMIN-only.

## Decisions (locked)

1. **Sign-off is blocked** until the executive has zero assigned **actionable** tickets that are not `CLOSED`, **and** zero `PENDING` handovers they submitted.
2. **RESOLVED still blocks sign-off.** Close the ticket or hand it off; resolved is not done.
3. **Handover is not complete until the incoming executive Accepts.** Submit creates `PENDING`. Tickets stay assigned to the outgoing executive until Accept.
4. **Recipients** are CS executives **rostered on the incoming shift** (Morning 07:00–15:00, Evening 15:00–23:00, Night 23:00–07:00, `Asia/Dhaka`). Prefer Present; allow not-yet-clocked-in rostered people (flag in UI).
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

Use `isShiftRunningAt` / `liveShiftWorkDate` from `lib/roster/domain/shift-clock.ts` and `BASE_SHIFTS` from `lib/roster/domain/base-shifts.ts`.

At clock `now` in `Asia/Dhaka`:

1. Identify the **current** running shift (start inclusive, end exclusive; Night wraps).
2. Incoming shift is the next in order Morning → Evening → Night → Morning.
3. Incoming `workDate` is today, except Night starting at 23:00 uses today’s date; Morning after Night uses the next calendar date.
4. Load `RosterSlot` for that `workDate` + incoming `shiftId`, `User.role = CS_EXECUTIVE`, `accountStatus = ACTIVE`, exclude the outgoing user.
5. If the list is empty, handover submit is disabled; show “No executive is rostered on the next shift. Ask Admin.”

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

**Admin reassign (required for stuck work):** `reassignTicket(prisma, { ticketId, assigneeId, actor })` allowed for ADMIN only. Must cancel any PENDING handover items for that ticket first (or reject if a PENDING handover includes it). Source `ADMIN`. This is the escape hatch when nobody is rostered or a handover is stuck.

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

Wire `User` relations `handoversSent` / `handoversReceived`, `Shift.handovers`, `Ticket.handoverItems`.

A ticket may appear in at most **one PENDING** handover at a time.

## UI

### `/workspace/handover` — both roles

- **Outgoing tab (executive default):** list of open assigned work tickets (checkboxes, default all selected), incoming-shift recipient select, structured summary fields concatenated into `summary`:
  - Completed this shift
  - Still needs action
  - Urgent / at risk
  - Client commitments
- Submit disabled if no tickets, no recipient, or summary empty.
- List of my PENDING batches with “Waiting for acknowledgment” and Cancel.

- **Incoming tab:** PENDING batches to me. Ticket preview (number, subject, status, client due). Accept / Decline. Decline requires reason.

- **Admin:** read-only list of PENDING/ACCEPTED/DECLINED for today + link to Assignment. Can cancel a PENDING handover and then reassign.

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
