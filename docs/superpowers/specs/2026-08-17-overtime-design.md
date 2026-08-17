# TUUO CS Ops Overtime Design

Date: 2026-08-17  
Last updated: 2026-08-17  
Status: Implemented

This spec adds Admin **Overtime** under Roster. Admin can assign overtime immediately, and later approve or reject auto overtime when clock-in exists. Auto generation is out of this pass.

Related: [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md).

## Implementation status (2026-08-17)

Shipped: Prisma `OvertimeEntry` (migrations `20260817070000_overtime_entries`, `20260817100000_overtime_shift`), Admin `/roster/overtime` with **Assign overtime** and **Review overtime** popups plus an on-page list. Assign is executive first, then that person’s current-week rostered shifts, then hours and an optional note. Overtime can only be assigned onto a live current-week `RosterSlot`. Assigned overtime is approved on submit and stored with that `shiftId`. Auto overtime (`PENDING` or `APPROVED`) shows on the Current Roster shift cell as soon as it exists; Admin review lives on `/roster/overtime`; **Reject** removes it from the roster, **Approve** keeps it. Auto generation from clock-in is still later. Attendance **OT** stays 0.

## Goal

Give Admin a Roster nested page to (1) pre-authorize overtime for a CS Executive and (2) review system-detected extra hours. Assigned overtime is granted on submit. Auto overtime appears on the roster immediately (`PENDING`) and stays unless Admin rejects it.

## Roles and access

- `ADMIN` only.
- Route `/roster/overtime`. `requiredRolesForPath` must check this path **before** the `/roster/` prefix (same pattern as `/leave/balances`).
- Page uses `requireRole(["ADMIN"])`. Hiding the nav item is not authorization.
- CS Executives do not see Overtime in the sidebar. Unknown or forbidden access redirects to `/workspace/support-desk?notice=forbidden`.

## Routes and nav

Admin Roster children:

| Path | Who | Screen |
|------|-----|--------|
| `/roster/current` | both | Current board |
| `/roster/history` | both | Past published weeks |
| `/roster/overtime` | ADMIN | Overtime landing: two popups + list |

`/roster` still redirects to `/roster/current`.

## Data model

New Prisma model. Do not add clock-in fields to `AttendanceDay` in this pass. Do not change `Shift`.

```
enum OvertimeSource {
  ASSIGNED
  AUTO
}

enum OvertimeStatus {
  PENDING
  APPROVED
  REJECTED
}

model OvertimeEntry {
  id            String          @id @default(cuid())
  userId        String
  workDate      DateTime        @db.Date
  shiftId       String?
  extraMinutes  Int
  note          String?
  source        OvertimeSource
  status        OvertimeStatus
  createdById   String
  reviewedById  String?
  reviewedAt    DateTime?
  reviewNote    String?
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt
  user          User            @relation("OvertimeSubject", fields: [userId], references: [id], onDelete: Restrict)
  shift         Shift?          @relation(fields: [shiftId], references: [id], onDelete: SetNull)
  createdBy     User            @relation("OvertimeCreator", fields: [createdById], references: [id], onDelete: Restrict)
  reviewedBy    User?           @relation("OvertimeReviewer", fields: [reviewedById], references: [id], onDelete: SetNull)

  @@unique([userId, workDate, source])
  @@index([status, workDate])
  @@index([shiftId])
}
```

- `workDate` is a calendar date in `Asia/Dhaka`, stored as a UTC date (same convention as roster `workDate`).
- `shiftId` is required when Admin assigns overtime. It is the `Shift` of the current-week `RosterSlot`. `AUTO` rows may leave it null until clock-in exists. Deleting an extra shift type sets `shiftId` to null (`onDelete: SetNull`).
- `extraMinutes` is a positive multiple of 30 (UI extra hours in 0.5 steps). Minimum 30 (0.5 hours). Maximum 720 (12 hours).
- `note` optional, trimmed, max 200 characters. Empty string stores as null.
- At most one `ASSIGNED` and one `AUTO` row per person per date.
- `User` gains `overtimeEntries`, `createdOvertime`, and `reviewedOvertime` relations.

Domain helpers:

- `hoursToExtraMinutes(hours: number): number` — reject if not a 0.5-step in range.
- `formatOvertimeHours(extraMinutes: number): string` — e.g. `2.5`.

## Assign overtime (popup)

Strict order. Do not show later fields until the previous choice is made.

1. Admin selects the executive (active CS Executives).
2. The form then lists that executive’s **current-week** roster slots (date, shift name, start–end). Changing the executive clears the shift choice. If this week has no slots at all: **This week's roster has no assignments yet. Start the week and assign this executive to a shift first.** If the week has slots but this person has none: **This executive is not assigned to a shift this week.**
3. Admin selects one of those assigned shifts.
4. Extra hours (`type="number"` min 0.5 max 12 step 0.5) and an optional note appear only after a shift is selected.

`listOvertimeBoard` returns `assignments`: current-week `RosterSlot` rows `{ userId, workDate, shiftId, shiftName, startTime, endTime }`, ordered by date then shift sort. Empty when the week is not started or nobody is assigned.

Save as `source = ASSIGNED`, `status = APPROVED`, `createdById = actor`. `reviewedById` / `reviewedAt` stay null (no review step). Form posts `userId`, `workDate`, `shiftId`, `extraHours`, optional `note`. Server resolves the current week from `now` (`calendarDateInTimeZone` + `weekBoundsContaining`) and requires a matching `RosterSlot` for that person, date, and shift on that week.

Reject with a stable error string when:

- Actor is not Admin
- Person is missing, not `ACTIVE`, or not `CS_EXECUTIVE`
- Date is missing or not a real `YYYY-MM-DD`
- The date is outside the current week, or there is no slot for that person + shift + date this week (`NOT_ROSTERED_THIS_WEEK`: **Select a shift this executive is assigned this week.**)
- Extra hours are missing, ≤ 0, not a 0.5 step, or above 12
- An `ASSIGNED` row already exists for that person and date

A free date picker is not allowed. Next-week slots are not listed. Company holidays that already have a roster slot this week can still receive assigned overtime.

Audit: `OVERTIME_ASSIGNED` with `userId`, `workDate`, `shiftId`, `extraMinutes`.

## Review auto overtime (popup)

Lists `source = AUTO` and `status = PENDING`, newest date first.

This pass: the list is always empty. Empty copy: **No auto overtime to review. Extra hours will appear here once clock-in exists.**

Approve / Reject only when `source = AUTO` and `status = PENDING`.

- Approve → `APPROVED`, set `reviewedById`, `reviewedAt`
- Reject → `REJECTED`, set `reviewedById`, `reviewedAt`, optional `reviewNote` (trimmed, max 200)

Reject with a stable error when the row is missing, not pending, or not `AUTO`. Assigned rows never appear in this popup.

Audit: `OVERTIME_APPROVED` / `OVERTIME_REJECTED`.

Clock-in that creates `AUTO` rows is a later spec. Do not invent hours-worked in this pass.

## Screen

`/roster/overtime`

- Title **Overtime**. Kicker Roster. Subtitle: Admin assigns overtime; auto extra hours are reviewed here when clock-in exists.
- Two buttons: **Assign overtime** and **Review overtime**. Each opens the existing `Modal` pattern (Create holiday / Edit leave limits).
- Assign modal: executive first; then that person’s current-week assigned shifts; then extra hours and optional note; Cancel always; Assign (`PendingButton` “Saving…”) only after a shift is selected. Fields and buttons disabled while pending. Error under the actions. Success closes the modal and revalidates the page.
- Review modal: pending AUTO list with Approve / Reject. Empty state as above. Pending buttons disable while a review is in flight.
- Page table (not inside the modals): Employee (name + employee ID), Date, Hours, Source (`Assigned` / `Auto`), Status (`Approved` / `Pending` / `Rejected`), Note. Newest date first.
- Empty table: **No overtime recorded yet.**
- Loading: page `loading.tsx`; modal fields and buttons disabled while pending.
- Error: `FormError` / action error on the page and in the open modal.

## Current Roster

Approved and pending overtime appears on `/roster/current` (and next-week view) only when that executive is still assigned to **that same shift** on that date:

- Person chip in that shift cell: **OT 2.5h** using `formatOvertimeHours`
- Date cards and the People rail do not show overtime
- If the executive is moved or unassigned from that shift, the OT mark leaves the board (the overtime row remains)
- `AUTO` rows show while `PENDING` or `APPROVED`. **Reject** removes them from the roster. They must still have a matching live slot and `shiftId`
- Assign / review revalidates `/roster/current`

## Out of scope

Clock-in / sign-off, generating `AUTO` rows, Attendance **OT** pill (stays 0), executive overtime view, editing or deleting an assigned row, overtime pay, and notifying the executive.

## Tests

- Unit: `hoursToExtraMinutes` / format; overtime keyed by person + date + shift; `requiredRolesForPath("/roster/overtime")` is Admin-only; executives cannot access the path.
- Integration: assign without a current-week slot fails (`NOT_ROSTERED_THIS_WEEK`); `listOvertimeBoard` returns that week’s slots after roster assign; matching slot succeeds; wrong shift or next-week date fails; duplicate assign fails; non-executive target fails; review of `ASSIGNED` fails; review of missing AUTO fails; list of pending AUTO is empty until clock-in creates rows; roster board OT includes `shiftId` and disappears if the person leaves that shift; pending `AUTO` OT appears on the roster, stays after approve, and leaves after reject.
- E2E: Admin can open Roster → Overtime, open Assign, and see hours only after a current-week shift exists. CS Executive hitting `/roster/overtime` is denied.

## Cross-layer sequence

1. Domain errors, minutes helpers, Prisma `OvertimeEntry` + migration.
2. `lib/overtime/server/overtime-service.ts` + Admin actions with `requireRole(["ADMIN"])`.
3. Auth: `requiredRolesForPath`, Admin Roster nav, `app-shell` icon, `/roster/overtime` page + loading/error.
4. UI: landing, two modals, table states.
5. Tests and AGENTS.md / roster spec route notes when this ships.
