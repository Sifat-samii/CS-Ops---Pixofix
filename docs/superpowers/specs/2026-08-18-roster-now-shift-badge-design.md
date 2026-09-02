# Current Roster Now Shift Badge

Date: 2026-08-18  
Last updated: 2026-09-01
Status: Implemented

Adds a current-state card on Current Roster this-week shift column headers when that shift type is running in `Asia/Dhaka` and its start date is inside the displayed week, matching the **Today** weekday card (border, fill, colored title, **Now** pill). The assignment cell on the shift’s start-date row gets the same shift-color highlight. Idle shift headers keep their existing tint; the live header and cell use that same shift color, not the date-card accent. Morning is accent, Evening cyan, Night warning, extra Admin types success — keyed by shift id, not column index, so inserting Early Evening does not recolor Night.

## Behavior

- The live shift header uses the same current-state chrome as **Today**: colored title, stronger fill, matching border, and a **Now** pill on the same row as the shift name so header height does not jump.
- A shift belongs to the Asia/Dhaka calendar date on which it starts. After midnight, Night remains the running shift but its work date is the previous day: Tuesday 02:00 highlights Monday Night. At Monday 02:00, Sunday Night belongs to the previous week, so the new current-week board shows no Night **Now** header or cell until Monday Night starts at 23:00. Closed holiday cells stay Closed with no live fill.
- This-week Current Roster only (`/roster/current`, not `?view=next`, not History).
- If two shift types both cover the current clock, resolve each start date independently and badge every matching column whose work date is in the displayed week.
- Start is inclusive, end is exclusive: at 15:00 Evening is **Now**, not Morning; at 23:00 Night; at 07:00 Morning. Overnight Night `23:00–07:00` is **Now** from 23:00 through 06:59.
- If no shift covers the clock (gap in extra types), show no badge.
- The board ticks the Dhaka clock about every 30 seconds so **Now** moves at a shift boundary without a refresh.
- Presence pips still follow the covering assignment window, so people finishing last night’s Night keep their status on yesterday’s Night cards until 07:00.

## Implementation

- Domain: `liveShiftWindows` in `lib/roster/domain/shift-clock.ts` (this-week **Now** uses Current = every covering shift). Assignment Next/Previous and handover incoming use the same helper’s other windows (extras that start mid-shift are included on Next). Column color role: `shiftColumnTone` in `lib/roster/domain/base-shifts.ts`.
- Dhaka clock of day: `clockTimeInTimeZone` in `lib/hr/calendar.ts`.
- UI: `app/components/roster-board.tsx` `PublishedBoard` when `view === "current"`.
- No schema or API change.

## Tests

- Unit: same-day windows, overnight Night, exclusive end, overlapping extra types, overnight work date is the start date, base vs extra column tones.
- E2E: after this week is started, This week shows **Now**; Next week does not.
