# TUUO CS Ops Roster, Leave, and Attendance Design

Date: 2026-08-17  
Last updated: 2026-08-31  
Status: Implemented

This spec is the contract for Roster, Leave, and Attendance. Team directory and account admin remain a separate module ([2026-08-16-team-module-design.md](./2026-08-16-team-module-design.md)). Admin-created company holidays are a separate spec ([2026-08-17-company-holiday-design.md](./2026-08-17-company-holiday-design.md)). Admin overtime is a separate spec ([2026-08-17-overtime-design.md](./2026-08-17-overtime-design.md)). Clients is a separate shipped module ([2026-08-17-clients-module-design.md](./2026-08-17-clients-module-design.md)).

## Implementation status (2026-08-17)

Shipped together:

- Prisma models `Shift`, `RosterWeek`, `RosterSlot`, `LeaveRequest`, `LeaveEntitlement`, `AttendanceDay`, `WeeklyHolidayWorkingDay` (migrations `20260817020000_roster_leave_attendance`, `20260817040000_remove_attendance_off`, `20260817060000_leave_entitlements`, `20260822040000_weekly_holiday_working_day`)
- Domain calendar in `Asia/Dhaka`, Mondayâ€“Sunday weeks, weekly holiday Sunday only
- Admin Current Roster with live drag-and-drop, New shift next-week draft, next-week CSV import, Publish, add extra shift types, and remove extra types (not Morning / Evening / Night). Holiday Closed keys Prisma `@db.Date` rows with `storedDateKey` (Dhaka calendar day). Standing next-week plan is shipped ([2026-08-22-standing-next-week-roster-design.md](./2026-08-22-standing-next-week-roster-design.md))
- Current roster grid (`app/components/roster-board.tsx`): compact weekday cards down the left (weekday + month-day; **Today** and **Holiday** badges when those apply); seeded Morning `07:00â€“15:00`, Evening `15:00â€“23:00`, overnight Night `23:00â€“07:00` across the top, with extra Admin-added types inserted by start time. Every shift belongs to the Asia/Dhaka date on which it starts, so Sunday 23:00â€“Monday 07:00 is Sunday Night. This-week live state uses a **Today**-style header (**Now** pill inline with the name) plus a solid highlight on the shiftâ€™s start-date assignment cell, only when that date is inside the displayed week. Morning stays accent, Evening cyan, Night warning, extra Admin types success. Next week and History do not. Extra Admin-added types show a remove control on the column header; People rail on the right for Admin only (executive count; drop target **Drop here to unassign**). CS Executives see the published grid without the People rail. No extra drag-instruction copy on the live board. Company-holiday and Sunday weekly-holiday rows are **Closed** and not droppable. No Off shift. Approved leave shows **On leave** on the personâ€™s card. Assigned and pending auto overtime show **OT** hours only on that executiveâ€™s chip in the assigned shift cell; reject removes auto OT from the board. Only active `CS_EXECUTIVE` people are rosterable; Admins are excluded from shift scope and the attendance board
- Roster History of published weeks that have ended (read-only)
- Leave: CS Executives request and cancel their own leave; Admins only review (approve/reject). Review Requests and Balance + Holidays for Admin; My requests and read-only Balance + Holidays (own row only) for executives. `/leave/history` is available to both roles (Admin sees all executives; CS executives see own closed records; CSV when rows exist). Live types Casual / Sick / Unpaid / Early (default 5 days; Admin edits per-person `LeaveEntitlement`). Request form omits retired `ANNUAL`; existing `ANNUAL` rows were remapped to `CASUAL`
- Admin attendance **Day board** (header **Attendance** / **Day board** via `PageHeader` in `attendance-board.tsx`; `pageTitleFromPath("/attendance")` maps the same pair so the shell matches the sidebar child before hydrate). Compact status-count chips (`inline-flex`, icon + number + label) share a row with Refresh. Employee table: Employee, Shift, read-only Status; Login / Sign-off / Late / Left early / Break / Busy / Tags / Idle / Worked Hours. No Off status, no filter bar, no date column. `/attendance/history` is the monthly **Attendance Record** (`attendance-record.tsx`, `getMonthlyAttendanceRecord`): present / absent / leave per person, month navigation, day picker onto the board. CS executives clock in with **Present** and **Sign off** from the header chip. Idle and overtime stay blank until those signals exist
- Nested nav, prefix auth, loading/empty/error states, unit/integration/e2e coverage

## Roles and access

- `ADMIN` owns roster editing and attendance.
- `CS_EXECUTIVE` may view the **published** roster, request leave, and open Balance + Holidays for the year grid plus their own entitlements.
- `/roster` and `/leave` paths are reachable by both roles; `/roster/overtime` and `/attendance` (and nested attendance paths) are Admin-only.
- Hiding buttons is not authorization. Mutations use `requireRole`.
- CS Executive `/profile` is a read-only own-profile view. SOP, analytics, and notifications are shipped elsewhere.

`requiredRolesForPath` and `proxy.ts` use prefix matching for `/roster/`, `/leave/`, and `/attendance/`. `/roster/overtime` is checked first so it stays Admin-only. `/leave/history` is both roles (Admin sees all executives; CS executives see only their own closed records).

## Routes

| Path | Who | Screen |
|------|-----|--------|
| `/roster` | both | Redirect to `/roster/current` |
| `/roster/current` | both | This week / next week board |
| `/roster/history` | both | Past published weeks |
| `/roster/overtime` | ADMIN | Assign overtime on a current-week rostered shift; review auto overtime (pending auto hours show on the roster until rejected) |
| `/leave` | both | Redirect to `/leave/requests` |
| `/leave/requests` | both | Admin Review Requests; executive My requests |
| `/leave/balances` | both | Calendar-year PH + CH month columns (current month **Now**) above leave balances. Weekly Sunday is non-working but is not listed. Executives see only their own row; Create holiday and Edit limits stay Admin-only |
| `/leave/history` | both | Closed leave records. Admin sees all executives; CS executives see only their own. CSV when records exist |
| `/attendance` | ADMIN | Day board (header **Attendance** / **Day board**; compact status-count chips; read-only status; no Off, no filter bar, no date column) |
| `/attendance/history` | ADMIN | Monthly Attendance Record (present / absent / leave per person; month navigation; day picker onto the board) |

## Roster

- One `RosterWeek` per `weekStart`. Status `DRAFT` or `PUBLISHED`.
- Current Roster is the published week that contains **today in Asia/Dhaka**.
- Starting this week creates a **published** empty week so in-week drag-and-drop writes immediately (no second publish for tweaks).
- **New shift** copies live This weekâ€™s slots +7 days onto the next-week `DRAFT` (replacing unpublished edits). Admin can also **Import CSV** on Next week to create or replace that draft from a weekly Name/ID spreadsheet (see [2026-08-22-next-week-roster-csv-import-design.md](./2026-08-22-next-week-roster-csv-import-design.md)). Publish makes that snapshot visible to executives and writes the standing plan. Next week shows **Same as current week** or **Modified**. This-week edits do not write the plan. Unpublished next-week drafts are discarded at Dhaka Monday rollover (`ensureStandingRoster`). See [2026-08-22-standing-next-week-roster-design.md](./2026-08-22-standing-next-week-roster-design.md).
- Multiple published weeks may exist (this week and an already-published next week). History is published weeks with `weekEnd` before today, read-only.
- Named reusable shifts. Seeded Morning `07:00â€“15:00`, Evening `15:00â€“23:00`, and overnight Night `23:00â€“07:00`. Admins can add more types and remove those extra types from the column header; Morning, Evening, and Night cannot be removed. Extra types insert by start time among the columns (for example a 13:00â€“21:00 type sits between Morning and Evening), not at the far right. Removing an extra type unassigns anyone on it. The current roster board lists compact weekday cards down the left, shifts across the top, and the people list on the right for Admin only. Executives see the published grid without the People rail. Date cards show **Today** when the row is today in `Asia/Dhaka` and **Holiday** when that date is a company holiday or the Sunday weekly holiday; holiday cells show **Closed** and do not accept drops. Admin can toggle that Sunday holiday off to assign people; turning it back on unassigns everyone on that date. This-week live shift resolves the work date from the shift start: before an overnight end, it uses the previous calendar date. The **Now** header and matching cell highlight appear only when that work date is in the displayed week; overlapping extra types can each resolve and show independently. Morning stays accent, Evening cyan, Night warning, extra types success (`shiftColumnTone`). The clock ticks about every 30 seconds. Next week and History omit the live state. There is no Off shift; Admins drop a person onto **Drop here to unassign** (or the People list) to unassign them. The live board has no extra drag-instruction paragraph. Approved leave shows **On leave** on that personâ€™s card. Assigned and pending auto overtime show **OT 2.5h** (or the hours) only on that executiveâ€™s chip in the assigned shift cell. Rejected auto overtime leaves the board. If they are moved or unassigned from that shift, the OT mark leaves the board.
- Only active `CS_EXECUTIVE` people are in shift scope. Admins cannot be assigned to a roster slot and do not appear on the attendance day board.
- One person, one shift per day (`unique(rosterWeekId, userId, workDate)`).
- Dropping onto a day with **approved leave** requires confirmation. The server rejects the assign unless `acknowledgeLeaveConflict` is set.

## Leave

Hangs off existing `User` + date range.

- Types: `CASUAL`, `SICK`, `UNPAID`, `EARLY`. UI labels are Casual Leave, Sick Leave, Unpaid Leave, and Early Leave. The Prisma `LeaveType` enum still includes retired `ANNUAL` (Postgres enums are not dropped). Migration `20260817060000_leave_entitlements` remapped existing `ANNUAL` rows to `CASUAL`; new requests cannot select it, and any leftover `ANNUAL` usage counts as `CASUAL`.
- Status: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`. `/leave/history` is CS Executive-only (own closed records).
- CS Executives request leave for **themselves** only. Admins do not request leave; they only review.
- Pending/approved ranges cannot overlap
- Admin Review Requests lists pending/approved/rejected with All / Pending / Approved / Rejected tabs. Approve/Reject only on pending rows.
- Balance + Holidays is reachable by both roles. The holidays board shows every month of the current calendar year; the current month is marked **Now**. Public catalog dates use `PH`, company holidays use `CH`, and past dates use a disabled / Past state. Weekly Sundays are a non-working day for roster, leave used-days, and attendance unless Admin has toggled that date as a working day (`WeeklyHolidayWorkingDay`), but they are not listed on this grid. Admins can create and remove a company holiday (not on Sunday). Executives see the same year grid read-only. Balances are active CS Executives only; `listLeaveBalances` takes the signed-in `viewerId` and returns only that personâ€™s row when the viewer is a CS Executive. The Agent column shows an initials avatar, name, designation, and employee ID. Used days come from approved leave in the Julyâ€“June fiscal year. Each type starts at **5 days**; Admin can edit that personâ€™s limit from the row Edit control. Company holiday dates and active weekly Sundays are skipped in used-day counts.
- History is CS Executive-only at `/leave/history` (own closed records, CSV when rows exist). Admin is denied. Nested Leave nav currently omits the History link; the URL remains valid.

## Attendance

Admin day board in the existing dark ops shell. Executives do not administer attendance. Rows are active `CS_EXECUTIVE` people only; Admins do not appear.

`/attendance` defaults to today in `Asia/Dhaka`. The shell header is kicker **Attendance** and title **Day board** (`PageHeader`; path fallback in `lib/shell/page-title.ts` matches). `/attendance/history` is the monthly **Attendance Record**; its day picker opens the board for that date. There is no search, shift, or date-range filter bar on the board.

Compact status-count chips (`inline-flex`, icon + number + label) sit on one row with Refresh: Present, Late, Absent, On leave, Early leave, OT (0 until overtime is tracked on this board).

Employee table columns: Employee, Shift, Status, Login, Sign-off, Late, Left early, Break, Busy, Tags, Idle, Worked Hours. There is no date column. Status is a read-only pill (`Present`, `Absent`, `On leave`). Login is first sign-in in the shift. Sign-off, Late, Left early, and Worked Hours come from clock-in / sign-off. Break and Busy come from availability intervals. Idle stays `â€”`. Tags show **Late {duration}**, **Left early {duration}**, and **On leave** when those apply.

- Status: `PRESENT`, `ABSENT`, `LEAVE` (read-only; no Off)
- Source: `AUTO` from roster and leave. Admins cannot change attendance status. Executives set Present by clocking in.
- Suggestion: approved leave â†’ `LEAVE`; rostered â†’ `ABSENT` until clock-in. Unassigned people with no leave are not listed.
- Opening a day persists missing AUTO rows for rostered or on-leave people.
- Shift on each row comes from the roster. Admins do not appear.

Clock-in / Sign off: [2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md).

## Out of scope

Analytics, notice, notifications, and SOP. CS Executive `/profile` is a read-only own-profile view outside this spec. Clients is specified in [2026-08-17-clients-module-design.md](./2026-08-17-clients-module-design.md). Also out of this spec: BullMQ, real Gmail, MinIO, ClamAV, RLS, live â€œon duty nowâ€ board, and a generic `HrEvent` table. Company holidays are specified in [2026-08-17-company-holiday-design.md](./2026-08-17-company-holiday-design.md). Next-week CSV import is specified in [2026-08-22-next-week-roster-csv-import-design.md](./2026-08-22-next-week-roster-csv-import-design.md). The standing next-week plan is specified in [2026-08-22-standing-next-week-roster-design.md](./2026-08-22-standing-next-week-roster-design.md).

