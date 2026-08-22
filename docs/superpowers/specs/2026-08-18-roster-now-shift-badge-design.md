# Current Roster Now Shift Badge

Date: 2026-08-18  
Status: Implemented

Adds a current-state card on Current Roster this-week shift column headers when that shift type is running in `Asia/Dhaka`, matching the **Today** weekday card (border, fill, colored title, **Now** pill). The assignment cell on **today’s row** in that column gets the same shift-color highlight. Idle shift headers keep their existing tint; the live header and cell use that same shift color, not the date-card accent. Morning is accent, Evening cyan, Night warning, extra Admin types success — keyed by shift id, not column index, so inserting Early Evening does not recolor Night.

## Behavior

- The live shift header uses the same current-state chrome as **Today**: colored title, stronger fill, matching border, and a **Now** pill on the same row as the shift name so header height does not jump.
- Highlight only today’s assignment cell in that column — not the whole column, not yesterday’s overnight cell, and not every cell on Today. After midnight, Night is still **Now**, and the highlighted cards are Saturday Night when today is Saturday (the Today × Now intersection). Closed holiday cells stay Closed with no live fill. The column header can still show **Now**.
- This-week Current Roster only (`/roster/current`, not `?view=next`, not History).
- If two shift types both cover the current clock, badge every matching column and highlight each matching cell on today.
- Start is inclusive, end is exclusive: at 15:00 Evening is **Now**, not Morning; at 23:00 Night; at 07:00 Morning. Overnight Night `23:00–07:00` is **Now** from 23:00 through 06:59.
- If no shift covers the clock (gap in extra types), show no badge.
- The board ticks the Dhaka clock about every 30 seconds so **Now** moves at a shift boundary without a refresh.
- Presence pips still follow the covering assignment window, so people finishing last night’s Night keep their status on yesterday’s Night cards until 07:00.

## Implementation

- Domain: `isShiftRunningAt` and `liveShiftWorkDate` in `lib/roster/domain/shift-clock.ts`. Column color role: `shiftColumnTone` in `lib/roster/domain/base-shifts.ts`.
- Dhaka clock of day: `clockTimeInTimeZone` in `lib/hr/calendar.ts`.
- UI: `app/components/roster-board.tsx` `PublishedBoard` when `view === "current"`.
- No schema or API change.

## Tests

- Unit: same-day windows, overnight Night, exclusive end, overlapping extra types, live work date always today, base vs extra column tones.
- E2E: after this week is started, This week shows **Now**; Next week does not.
