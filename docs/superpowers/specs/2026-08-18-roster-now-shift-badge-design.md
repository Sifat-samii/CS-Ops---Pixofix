# Current Roster Now Shift Badge

Date: 2026-08-18  
Status: Implemented

Adds a current-state card on Current Roster this-week shift column headers when that shift type is running in `Asia/Dhaka`, matching the **Today** weekday card (border, fill, colored title, **Now** pill). Idle shift headers keep their existing tint; the live header uses that same shift color, not the date-card accent.

## Behavior

- The live shift header uses the same current-state chrome as **Today**: colored title, stronger fill, matching border, and a **Now** pill. Morning stays accent, Evening cyan, Night warning. Do not highlight the whole column or today’s cell.
- This-week Current Roster only (`/roster/current`, not `?view=next`, not History).
- If two shift types both cover the current clock, badge every matching column.
- Start is inclusive, end is exclusive: at 15:00 Evening is **Now**, not Morning; at 23:00 Night; at 07:00 Morning. Overnight Night `23:00–07:00` is **Now** from 23:00 through 06:59.
- If no shift covers the clock (gap in extra types), show no badge.
- Company-holiday rows stay Closed; the column header can still show **Now** because the badge is about the shift clock, not whether that day is staffed.
- Compute the clock when the page loads. Do not tick across shift boundaries in this pass.

## Implementation

- Domain: `isShiftRunningAt(startTime, endTime, clock)` in `lib/roster/domain/shift-clock.ts`. Clock is `HH:mm`.
- Dhaka clock of day: `clockTimeInTimeZone` in `lib/hr/calendar.ts`.
- UI: `app/components/roster-board.tsx` `PublishedBoard` when `view === "current"`.
- No schema or API change.

## Tests

- Unit: same-day windows, overnight Night, exclusive end, overlapping extra types.
- E2E: after this week is started, This week shows **Now**; Next week does not.
