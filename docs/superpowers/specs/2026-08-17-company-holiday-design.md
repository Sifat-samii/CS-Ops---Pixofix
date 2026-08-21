# TUUO CS Ops Company Holiday Design

Date: 2026-08-17  
Last updated: 2026-08-20  
Status: Implemented

This spec adds Admin-created **company holidays** on Balance + Holidays. Bangladesh public holidays stay the existing catalog. Company holidays are non-working days for roster, leave used-days, and attendance.

Related: [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md).

## Implementation status (2026-08-17)

Shipped: Prisma `CompanyHoliday`, Admin **Create holiday** on `/leave/balances`, `CH` year-grid cards, roster date **Holiday** / cells **Closed** (drops disabled) plus `assignRosterSlot` reject, leave day counts skip company dates, attendance banner with no AUTO rows.

## Goal

Let an Admin record a company holiday (date + name) when the office is closed. That date appears on the year grid and cannot be treated as a working day.

## Roles and access

- `ADMIN` creates holidays. `createCompanyHoliday` uses `requireRole(["ADMIN"])`. `/leave/balances` is reachable by both roles; executives see the year grid read-only.
- Hiding the button is not authorization.
- CS Executives do not create holidays. They see the year grid on Balance + Holidays and the effect on roster (cannot be assigned) and leave day counts.

## Data model

New Prisma model. Public holidays stay in `lib/leave/domain/holidays.ts` (`BANGLADESH_HOLIDAYS`). Do not introduce a generic `HrEvent` table.

```
model CompanyHoliday {
  id          String   @id @default(cuid())
  date        DateTime @unique @db.Date
  name        String
  createdById String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  createdBy   User     @relation("CompanyHolidayCreator", fields: [createdById], references: [id], onDelete: Restrict)
}
```

- `date` is a calendar date in `Asia/Dhaka` stored as UTC date (same convention as roster `workDate`).
- `name` is required, trimmed, 1–80 characters.
- One company holiday per date.
- `User` gains `createdCompanyHolidays CompanyHoliday[] @relation("CompanyHolidayCreator")`.
- No edit or delete in this pass.

Year-grid item shape (catalog + company, same list):

| Field | Public | Company |
|-------|--------|---------|
| `date` | `YYYY-MM-DD` | `YYYY-MM-DD` |
| `name` | catalog name | Admin name |
| `kind` | `PH` | `CH` |

`Opt` remains unused. Past dates (`date < today` in `Asia/Dhaka`) keep the existing disabled / Past state.

## Create rules

Admin submits date + name.

Reject with a stable error string when:

- Date is missing or not a real `YYYY-MM-DD`
- Name is blank or longer than 80 characters
- A company holiday already exists on that date
- A catalog public holiday already exists on that date
- Any `RosterSlot` exists on that date (Admin must unassign first)

Creating a past date is allowed; it shows as Past on the grid.

Audit: `COMPANY_HOLIDAY_CREATED` with `date` and `name` in details.

## Screen

`/leave/balances` Holidays header: year on the left cluster, **Create holiday** on the right.

Button opens the existing `Modal` pattern (same as Add New User):

- Date (`type="date"`)
- Name
- Cancel / Create holiday (`PendingButton` “Creating…”)
- `ActionError` for server errors
- Loading: button disabled while pending
- Success: close modal, revalidate `/leave/balances`, `/roster/current`, `/attendance`

Company cards use a **CH** badge (Public stays **PH**). Empty months still show `—`.

## Non-working day

Shared helper: `isCompanyHolidayDate(date, holidays)` / load company holiday dates from Prisma for the relevant range.

### Roster

`assignRosterSlot` rejects when `workDate` is a company holiday (`ROSTER_ERRORS.COMPANY_HOLIDAY`). On the current roster board, that date card shows **Holiday**, cells are **Closed**, and drops are disabled. Leave-conflict confirm does not override this.

Existing slots on a date cannot be created as a holiday (see create rules). Unassign remains allowed.

### Leave

`leaveDayCount` and fiscal-year used-days skip company holiday dates. A leave range may include a company holiday; that day does not count against entitlement. Public catalog dates are not skipped in this pass.

### Attendance

If the open day is a company holiday:

- Banner: `Company holiday: {name}`
- Employee table empty (existing empty state copy is fine; banner is the reason)
- Do not insert AUTO `AttendanceDay` rows for that date
- No new `AttendanceStatus` value

Attendance History may still list the date if older AUTO rows exist; opening it shows the banner and no new rows.

## Layers

| Layer | Change |
|-------|--------|
| DB | `CompanyHoliday` + migration |
| Domain | Merge year list; create validation; skip holiday dates in day counts; `isCompanyHolidayDate` |
| Service / actions | `createCompanyHoliday`; list balances merges catalog + DB; roster assign check; attendance board skip |
| UI | Create button + modal; CH badge; roster drop block; attendance banner |

## Tests

- Unit: merge year columns; create validation; leave day count skips company dates; past state unchanged
- Integration: Admin create; duplicate date; public-holiday clash; roster-slot clash; executive cannot create; roster assign rejected; attendance board empty on that day
- E2E: Admin sees **Create holiday** on `/leave/balances`

## Out of scope

Edit/delete, recurring holidays, converting public holidays into DB rows, treating catalog PH as non-working, a generic `HrEvent` table, and a new attendance status.
