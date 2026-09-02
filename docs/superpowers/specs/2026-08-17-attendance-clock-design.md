# TUUO CS Ops Attendance Clock-in / Clock-out

Date: 2026-08-17  
Last updated: 2026-09-02  
Status: Implemented

Related: [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md), [2026-09-02-shift-boundary-attendance-design.md](./2026-09-02-shift-boundary-attendance-design.md) (authoritative for shift-end Online, overtime runs, and auto Sign off).

This spec adds daily clock-in and sign-off for CS executives. Admins still only view the attendance board. Idle stays blank. Auto overtime from clock-in is still later.

## Goal

A rostered CS executive clocks in with **Present** and clocks out with **Sign off** from the header identity chip. The Admin board records login, clock-in, sign-off, late, left early, worked hours, and tags. Rostered people start **Absent**, not auto-Present.

## Roles and access

- Only `CS_EXECUTIVE` may Present or Sign off. Server actions call `requireRole(["CS_EXECUTIVE"])`.
- Admins do not appear on the board and do not get clock buttons. Hiding the button is not authorization.
- `/attendance` stays Admin-only.

## Data model

Keep one `AttendanceDay` per `(userId, workDate)`. Additive nullable timestamps only:

- `firstLoginAt DateTime?` â€” first sign-in during that shift
- `clockInAt DateTime?` â€” Present press
- `signOffAt DateTime?` â€” Sign off press

Do not store late, left-early, working, or tags. Derive them from the three timestamps plus the roster shift window in `Asia/Dhaka`.

Overnight Night (`23:00`â€“`07:00`) starts on `workDate` and ends the next calendar day. Grace is 15 minutes.

Backfill: existing `PRESENT` rows with null `clockInAt` become `ABSENT` (they were auto-marked).

## Status

Row create (board open or first clock action): approved leave â†’ `LEAVE`; rostered â†’ `ABSENT`. Never auto-`PRESENT`. Unassigned people with no leave are not listed.

- Present: `ABSENT` â†’ `PRESENT`, set `clockInAt`. Reject if already clocked in, already signed off, on leave, not rostered, outside the Present window, Admin, company holiday, or weekly holiday.
- Sign off: set `signOffAt`, leave status `PRESENT`. Reject if not clocked in or already signed off.
- One Present and one Sign off per shift (`workDate`). The day is then closed.

Present window: from 15 minutes before shift start through shift end. After shift end, Present is not allowed. Shift-end Sign off / Start Overtime, overtime runs, and 30-minute auto Sign off are specified in [shift-boundary attendance](./2026-09-02-shift-boundary-attendance-design.md). That spec also wins when an unsigned-off clock-in meets the next assigned shift: the previous day is closed first; they must Present again.

## Login vs clock-in

- **Login** (`firstLoginAt`): on a new `UserSession`, if the person is a CS executive, `firstLoginAt` is empty, and the sign-in instant falls in the shift window (15 minutes before start through end), snapshot `UserSession.createdAt`. Later sign-ins do not change it. An already-open session does not backfill.
- **Clock-in** (`clockInAt`): Present press. Late and Worked Hours use this, not login.

## Late, left early, worked hours, tags

Late only after clock-in: `clockInAt` is strictly after shift start + 15 minutes. Late column = clock-in time (`HH:mm` Asia/Dhaka). Tag `Late {duration from shift start}` (example `Late 22m`). Until they clock in they stay Absent with no Late tag.

Left early only after sign-off: `signOffAt` is strictly before shift end âˆ’ 15 minutes. Left early column = sign-off time. Tag `Left early {duration before shift end}`. At exactly end âˆ’ 15 minutes is not left early.

Worked Hours = elapsed clock-in to sign-off minus Break after sign-off ([assignment-availability](./2026-08-21-assignment-availability-design.md)). Blank until sign-off. Idle stays `â€”`. On leave tag unchanged. Tags may combine.

Duration copy: `22m`, `1h 5m`, `8h`.

## Header

The top-right identity chip is a control for CS executives. Click opens a menu:

- **Present** (green) when eligible
- **Sign off** when clocked in on the running shift
- After the shift, **Sign off** and **Start Overtime** on the shift-end notice ([shift-boundary attendance](./2026-09-02-shift-boundary-attendance-design.md))
- Signed off copy after Sign off
- No Present when not rostered, on leave, holiday, or outside the window (`No shift to clock in.` or the action error)

Disabled while submitting. Errors stay on the menu. Admin chip stays non-clickable.

## Admin board

Same table. Status Absent until clock-in, Present after, On leave when approved leave applies. Login / Sign-off / Late / Left early show `HH:mm` or `â€”`. Break and Busy come from availability intervals. Worked Hours shows duration after sign-off minus Break. Idle `â€”`. Late and Early leave compact chips count people with those flags. OT stays 0. History uses the same columns.

## Mutations

Admin-only board reads stay as they are. New executive actions in `lib/attendance/server` + `app/(protected)/attendance/actions.ts`. Revalidate `/attendance` and `/attendance/history`. Audit `ATTENDANCE_CLOCK_IN` and `ATTENDANCE_SIGN_OFF` with `workDate` only (no secrets).

Safe errors:

- `You are not rostered for this shift.`
- `You are on leave.`
- `You can only clock in during your shift.`
- `Already clocked in.`
- `Already signed off.`
- `Clock in before signing off.`

## Tests

- Unit: rostered suggestion is `ABSENT`; overnight window; late/early 15-minute boundaries; duration copy; tags.
- Integration: board creates Absent; on-time Present is Present without Late; late Present writes Late column + tag duration; Sign off writes working; left early; second Present rejected; first login snapshot once; Admin cannot clock in.
- E2E: Admin chip has no Present; rostered executive can Present then Sign off.

`pnpm release:check` must pass.

## Out of scope

Idle tracking, auto overtime from clock-in, Admin editing times, multiple punches per shift, CS Executive `/profile`, profile photos.

