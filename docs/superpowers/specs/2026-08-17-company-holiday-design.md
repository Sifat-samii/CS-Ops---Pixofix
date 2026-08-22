# TUUO CS Ops Company Holiday Design

Date: 2026-08-17  
Last updated: 2026-08-22  
Status: Implemented

This spec adds Admin-created **company holidays** on Balance + Holidays. Bangladesh public holidays stay the existing catalog. The weekly holiday is Sunday only (`WEEKLY_HOLIDAY_WEEKDAY` in `lib/hr/calendar.ts`) and is not listed on the year grid. Company holidays and **active** weekly Sundays are non-working days for roster, leave used-days, and attendance. Admin can toggle a specific Sunday off as a working day (`WeeklyHolidayWorkingDay`); company holidays still cannot land on Sunday.

Related: [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md).

## Implementation status (2026-08-22)

Shipped: Prisma `CompanyHoliday`, Admin **Create holiday** and per-card **Remove** on `/leave/balances`, `CH` year-grid cards, Sunday weekly holiday (not listed on the year grid), roster date **Holiday** / cells **Closed** (drops disabled) plus `assignRosterSlot` reject, leave day counts skip company and weekly-holiday dates, attendance banner with no AUTO rows. Later work: Prisma `WeeklyHolidayWorkingDay` (`20260822040000_weekly_holiday_working_day`); Admin can toggle that Sunday off on the current roster (`setWeeklyHolidayEnabled`); turning it back on unassigns everyone on that date. `createCompanyHoliday` still rejects every Sunday. `deleteCompanyHoliday` removes a `CH` row so that date is a working day again. `loadWorkingCalendar` keys Prisma `@db.Date` holiday and working-Sunday rows with `storedDateKey` (the `Asia/Dhaka` calendar day of that instant) so a Friday DATE is not closed as Thursday or Saturday.

## Goal

Let an Admin record a company holiday (date + name) when the office is closed. That date appears on the year grid and cannot be treated as a working day.

## Roles and access

- `ADMIN` creates and removes holidays. `createCompanyHoliday` and `deleteCompanyHoliday` use `requireRole(["ADMIN"])`. `/leave/balances` is reachable by both roles; executives see the year grid read-only.
- Hiding the button is not authorization.
- CS Executives do not create or remove holidays. They see the year grid on Balance + Holidays and the effect on roster (cannot be assigned) and leave day counts.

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

- `date` is a calendar date in `Asia/Dhaka` stored as UTC date (same convention as roster `workDate`). When reading a Prisma `@db.Date` `Date` back, use `storedDateKey` (Dhaka calendar day), not UTC `dateKey`, so a driver midnight in local offset does not shift Friday to another weekday.
- `name` is required, trimmed, 1–80 characters.
- One company holiday per date.
- `User` gains `createdCompanyHolidays CompanyHoliday[] @relation("CompanyHolidayCreator")`.
- Admin can delete a company holiday from its **CH** card. Public catalog dates have no remove control. Edit (rename or move) is still out of scope.

Year-grid item shape (catalog + company, same list):

| Field | Public | Company |
|-------|--------|---------|
| `date` | `YYYY-MM-DD` | `YYYY-MM-DD` |
| `name` | catalog name | Admin name |
| `kind` | `PH` | `CH` |

`Opt` remains unused. Weekly Sundays are non-working but are not year-grid items. Past dates (`date < today` in `Asia/Dhaka`) keep the existing disabled / Past state.

## Create rules

Admin submits date + name.

Reject with a stable error string when:

- Date is missing or not a real `YYYY-MM-DD`
- Name is blank or longer than 80 characters
- A company holiday already exists on that date
- A catalog public holiday already exists on that date
- The date is the Sunday weekly holiday
- Any `RosterSlot` exists on that date (Admin must unassign first)

Creating a past date is allowed; it shows as Past on the grid.

Audit: `COMPANY_HOLIDAY_CREATED` with `date` and `name` in details.

## Delete rules

Admin removes a company holiday by date from a **CH** card.

Reject with a stable error string when:

- Actor is not Admin
- No company holiday exists on that date

Deleting a past date is allowed. Public catalog dates cannot be deleted this way (they are not `CompanyHoliday` rows). After delete, that date is a working day again for roster, leave used-days, and attendance.

Audit: `COMPANY_HOLIDAY_DELETED` with `date` and `name` in details.

Success: revalidate `/leave/balances`, `/roster/current`, `/attendance`.

## Screen

`/leave/balances` Holidays header: year on the left cluster, **Create holiday** on the right.

Button opens the existing `Modal` pattern (same as Add New User):

- Date (`type="date"`)
- Name
- Cancel / Create holiday (`PendingButton` “Creating…”)
- `ActionError` for server errors
- Loading: button disabled while pending
- Success: close modal, revalidate `/leave/balances`, `/roster/current`, `/attendance`

Company cards use a **CH** badge (Public stays **PH**) and, for Admin, a trash control that confirms `Remove {name}? That date will become a working day again.` The control is disabled while pending. Empty months still show `—`. Weekly Sundays do not appear in this container. Public **PH** cards have no remove control.

## Non-working day

Shared helper: `isCompanyHolidayDate(date, holidays)` / load company holiday dates from Prisma for the relevant range.

### Roster

`assignRosterSlot` rejects when `workDate` is a company holiday (`ROSTER_ERRORS.COMPANY_HOLIDAY`) or an **active** Sunday weekly holiday (`ROSTER_ERRORS.WEEKLY_HOLIDAY`). A Sunday with a `WeeklyHolidayWorkingDay` row is a working day. On the current roster board, an active weekly-holiday date card shows **Holiday**, cells are **Closed**, and drops are disabled. Leave-conflict confirm does not override this.

Existing slots on a date cannot be created as a holiday (see create rules). Unassign remains allowed.

### Leave

`leaveDayCount` and fiscal-year used-days skip company holiday dates and **active** weekly Sundays. A Sunday Admin has toggled as a working day counts. A leave range may include closed dates; that day does not count against entitlement. Public catalog dates are not skipped in this pass.

### Attendance

If the open day is a company holiday:

- Banner: `Company holiday: {name}`
- Employee table empty (existing empty state copy is fine; banner is the reason)
- Do not insert AUTO `AttendanceDay` rows for that date
- No new `AttendanceStatus` value

If the open day is an **active** Sunday weekly holiday (and not also a company holiday):

- Banner: `Weekly holiday: Sunday`
- Same empty table and no AUTO rows

Attendance History may still list the date if older AUTO rows exist; opening it shows the banner and no new rows.

## Layers

| Layer | Change |
|-------|--------|
| DB | `CompanyHoliday` + migration |
| Domain | Merge year list; create validation; skip holiday dates in day counts; `isCompanyHolidayDate`; Sunday weekly holiday |
| Service / actions | `createCompanyHoliday` / `deleteCompanyHoliday`; list balances merges catalog + DB (not weekly Sundays); roster assign check; attendance board skip |
| UI | Create button + modal; CH badge and Admin remove; roster drop block; attendance banner |

## Tests

- Unit: merge year columns; create validation; leave day count skips company dates and Sundays; weekly Sundays exist as `WH` in domain only; past state unchanged
- Integration: Admin create; duplicate date; public-holiday clash; weekly-holiday clash; roster-slot clash; executive cannot create or delete; Admin delete restores a working day; roster assign rejected on company and Sunday; attendance board empty on those days; year grid omits `WH`
- E2E: Admin sees **Create holiday** on `/leave/balances`, can create then remove a company holiday; executives have no create or remove controls

## Out of scope

Edit (rename or move), recurring holidays, converting public holidays into DB rows, treating catalog PH as non-working, a generic `HrEvent` table, and a new attendance status.
