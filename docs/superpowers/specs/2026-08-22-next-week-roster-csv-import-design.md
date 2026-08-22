# Next-week roster CSV import

Date: 2026-08-22  
Last updated: 2026-08-22  
Status: Implemented

Admin can fill the **Next week** draft from a weekly shift spreadsheet, review the board (including unmatched rows), then **Publish**. This week, drag-and-drop, and **New shift** (clone) stay as they are.

## Goal

Upload a CSV in the existing weekly Name/ID block layout (Morning / Evening / Night, extra types allowed). The system places matched CS executives on that shift for every working day of **next week** in `Asia/Dhaka`. Admin publishes. Executives never import.

## CSV shape

Typical Google Sheet export:

1. Optional week title row (dates in the title are ignored).
2. Shift header row: one cell per shift, often spanning a Name + ID pair. Example: `Morning/Shift - A  (7:00 AM - 3:00 PM)`.
3. Column labels: `Name`, `ID No` (a block may be name-only).
4. People rows under each block.

The parser detects shift headers (Morning / Evening / Night, `Shift - A`, or clock ranges such as `7:00 AM - 3:00 PM`). It does not require a frozen column index. Blank rows and the title row are ignored. A file with no shift headers is rejected and nothing is written.

## Matching

- **People:** employee ID first, then normalized name. Target is `ACTIVE` `CS_EXECUTIVE` only. Admins, unknown IDs/names, and people in an unmapped shift column are skipped and listed.
- **Shifts:** map a block to an existing `Shift` by name (including extra Admin-added types) or by parsed start/end time. Import does not create shift types.
- **Days:** each matched person is assigned that shift on every next-week working day. Active Sunday weekly holidays and company holidays stay Closed (no slots). A Sunday Admin has toggled as a working day (`WeeklyHolidayWorkingDay`) is included.
- **Leave:** approved leave that day still creates a slot on the CSV shift so the existing **On leave** tag shows. Attendance already treats approved leave as leave, not a working day.
- **Replace:** a successful import that places at least one person deletes existing next-week draft slots and writes the CSV set. A second upload overwrites the first.
- **Duplicates:** first placement in the file wins; later rows for the same person are unmatched.

## Flow

Path: `/roster/current?view=next`. Admin only.

1. Upload `.csv` (no need to click **New shift** first).
2. If next week is missing, create an empty **DRAFT** (do not clone this week). If it is already a draft, replace its slots. If it is already **PUBLISHED**, refuse.
3. Show the board plus a report: placed count, unmatched rows (name, ID, reason), On leave names and dates.
4. If every row is unmatched, write nothing and error.
5. Admin may drag to fix, then **Publish**.

CSV title dates are ignored; the file always applies to next week.

## UI

- Next week header shows **Import CSV** only (no file control on the board). Clicking it opens a dialog for the file picker, import, errors, and the result report.
- Importing disables the control and shows **Importing…**. Closing the dialog returns to the board.
- Empty Next week copy: import a CSV or use **New shift** to clone this week, then Publish.
- Executives do not see the control. Authorization is `requireRole(["ADMIN"])`.

## Layers

No schema change. Reuse `RosterWeek` + `RosterSlot`.

| Layer | Responsibility |
|--------|----------------|
| `lib/roster/domain/roster-csv.ts` | Parse CSV, match people/shifts |
| `lib/roster/server/roster-service.ts` | `importNextWeekRoster` |
| `app/(protected)/roster/actions.ts` | Admin server action, multipart file |
| `app/components/roster-board.tsx` | Import control + report |

## Errors

Use `ROSTER_ERRORS` strings. Reject empty/unreadable files, files with no shift headers, next week already published, and imports that match nobody. Unmatched rows on a partial success are a report, not a hard failure.

## Tests

- Unit: dummy three-block file (Night without IDs); extra shift column; missing headers fail.
- Integration: match by ID; skip unknown person/shift; On leave slots; skip active Sunday weekly holidays and company holidays; second upload replaces; published next week refuses.
- E2E: Admin sees Import CSV on Next week; executive does not.

## Later (not this spec)

A standing next-week plan ([2026-08-22-standing-next-week-roster-design.md](./2026-08-22-standing-next-week-roster-design.md)) is shipped. Import still writes the next-week **DRAFT**; **Publish** writes the plan.
