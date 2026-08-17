import Link from "next/link";

import { formatCalendarDay } from "../../lib/hr/presenters";
import type { AttendanceHistoryDay } from "../../lib/attendance/server/attendance-service";
import { PageHeader } from "./page-header";

export function AttendanceHistory({ days }: { days: AttendanceHistoryDay[] }) {
  return (
    <section>
      <PageHeader
        kicker="Attendance"
        subtitle="Past days with saved attendance counts. Open a day to view it."
        title="Attendance History"
      />
      {days.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No past attendance yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              Counts appear after the attendance board has been opened.
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3">Present</th>
                <th className="px-4 py-3">Absent</th>
                <th className="px-4 py-3">On leave</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr className="border-t border-border" key={day.workDate}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-accent hover:underline"
                      href={`/attendance?from=${day.workDate}&to=${day.workDate}`}
                    >
                      {formatCalendarDay(day.workDate)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{day.present}</td>
                  <td className="px-4 py-3">{day.absent}</td>
                  <td className="px-4 py-3">{day.leave}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
