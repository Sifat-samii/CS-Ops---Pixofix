# Standing next-week roster plan

Date: 2026-08-22  
Last updated: 2026-08-22  
Status: Implemented

Related: [2026-08-17-roster-leave-attendance-design.md](./2026-08-17-roster-leave-attendance-design.md), [2026-08-22-next-week-roster-csv-import-design.md](./2026-08-22-next-week-roster-csv-import-design.md). Product language: [CONTEXT.md](../../../CONTEXT.md).

## Implementation status (2026-08-22)

Shipped: `RosterPatternSlot`, `ensureStandingRoster` on roster load, **Same as current week** / **Modified** on Next week, **Publish** writes the plan, Dhaka Monday rollover discards unpublished next-week drafts, first-week bootstrap copies This week as it ended. **New shift** copies live This week onto the next-week draft.

## Goal

Admin plans the repeating week once. **Next week** opens from that standing plan, not from whatever this week currently looks like. Publishing next week is what updates the plan. Executives never edit the plan.

## Behaviour

- **Next week defaults from the standing plan.** Opening or creating the next-week draft fills from the plan, not from a live clone of this week (unless the first-week bootstrap below applies). **New shift** is the explicit copy of live This week onto Next week.
- **Same as current week vs Modified.** Next week shows a live-compare tag against this week’s published grid (person + shift + weekday). The tag is display only; it does not write the plan.
- **This-week edits do not write the plan.** Drag, unassign, extra shift types, Sunday toggle, and overtime on this week stay this week only.
- **Unpublished Next-week edits are discarded at Dhaka Monday rollover.** When the office calendar rolls to Monday in `Asia/Dhaka`, a still-draft next week is dropped. The new This week and Next week are seeded from the standing plan again. Lazy: `loadRosterBoard` / `startCurrentWeek` call `ensureStandingRoster`.
- **Publish writes the plan.** Admin **Publish** on next week both publishes that week for executives and replaces the standing plan with that snapshot.
- **First-week bootstrap.** If no standing plan exists yet, copy **This week as it ended** (the published current week at bootstrap time) into the plan. After that, this-week edits never update it.

CSV import still targets the next-week draft; Publish after import is what writes the plan.

## Layers

| Layer | What |
|--------|------|
| Domain | `lib/roster/domain/standing-plan.ts` — weekday mapping, `compareWeekAssignments`, `patternFromSlots` |
| DB | `RosterPatternSlot` (`userId` + `weekday` unique) |
| Server | `ensureStandingRoster`, `writeStandingPlan` on Publish, **New shift** replaces next-week slots from live This week |
| UI | Next week **Same as current week** / **Modified** beside Draft / Published |

## Tests

- Unit: weekday mapping; same people/shifts on matching weekdays; extra assignment is Modified
- Integration: tag + New shift copy; first-week Monday bootstrap; this-week edits do not carry; unpublished next-week edits discarded at the following Monday
- E2E: Admin Next week shows **Same as current week** after starting this week
