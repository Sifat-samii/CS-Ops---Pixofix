import Link from "next/link";

import {
  formatWeekNumber,
  formatWeekRange,
} from "../../lib/hr/presenters";
import type { RosterWeekRecord } from "../../lib/roster/server/roster-service";
import { PageHeader } from "./page-header";

export function RosterHistory({
  selected,
  weeks,
}: {
  selected: RosterWeekRecord | null;
  weeks: RosterWeekRecord[];
}) {
  return (
    <section>
      <PageHeader
        kicker="Roster"
        subtitle="Published weeks that have already ended. These boards are read-only."
        title="Roster History"
      />

      {weeks.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No past rosters yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              After a published week ends, it appears here.
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Week</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Assignments</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr className="border-t border-border" key={week.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-accent hover:underline"
                      href={`/roster/history?week=${week.id}`}
                    >
                      {formatWeekNumber(week)}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {formatWeekRange(week.weekStart, week.weekEnd)}
                  </td>
                  <td className="px-4 py-3">{week.slots.length}</td>
                  <td className="px-4 py-3">Published</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected ? (
        <div className="ui-panel mt-6 p-4">
          <h2 className="text-lg font-semibold tracking-tight">
            <span>{formatWeekNumber(selected)}</span>
            <span className="font-normal text-muted">
              {" "}
              · {formatWeekRange(selected.weekStart, selected.weekEnd)}
            </span>
          </h2>
          {selected.slots.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No assignments were published for this week.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {selected.slots.map((slot) => (
                <li key={slot.id}>
                  {slot.workDate} · {slot.user.name} · {slot.shiftName}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
