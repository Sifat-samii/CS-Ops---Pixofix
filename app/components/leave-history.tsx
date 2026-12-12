"use client";

import { calendarDateInTimeZone, dateKey } from "../../lib/hr/calendar";
import { formatMonthDay, LEAVE_TYPE_LABELS } from "../../lib/hr/presenters";
import {
  leaveDayCount,
  leaveDisplayId,
  leaveHistoryStatusLabel,
} from "../../lib/leave/domain/display";
import type { LeaveRequestRecord } from "../../lib/leave/server/leave-service";
import { LeaveStatusPill, LeaveTypePill } from "./leave-badges";
import { PageHeader } from "./page-header";

export function LeaveHistory({
  companyHolidayDates,
  rows,
  workingWeeklyHolidayDates = [],
}: {
  companyHolidayDates: string[];
  rows: LeaveRequestRecord[];
  workingWeeklyHolidayDates?: string[];
}) {
  const skipDates = new Set(companyHolidayDates);
  const workingDates = new Set(workingWeeklyHolidayDates);
  const days = (row: LeaveRequestRecord) =>
    leaveDayCount(row.startDate, row.endDate, skipDates, workingDates);
  return (
    <section>
      <PageHeader
        actions={
          rows.length > 0 ? <ExportCsvButton days={days} rows={rows} /> : null
        }
        kicker="Leave"
        subtitle="Past leave records and approvals"
        title="Leave History"
      />
      {rows.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No leave history yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              Closed requests will show up here.
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">To</th>
                <th className="px-4 py-3">Days</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr className="border-t border-border" key={row.id}>
                  <td className="px-4 py-3 font-medium text-accent">
                    {leaveDisplayId(row.id)}
                  </td>
                  <td className="px-4 py-3 font-semibold">{row.user.name}</td>
                  <td className="px-4 py-3">
                    <LeaveTypePill type={row.leaveType} />
                  </td>
                  <td className="px-4 py-3">{formatMonthDay(row.startDate)}</td>
                  <td className="px-4 py-3">{formatMonthDay(row.endDate)}</td>
                  <td className="px-4 py-3">
                    {days(row)}d
                  </td>
                  <td className="px-4 py-3">
                    <LeaveStatusPill completed status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ExportCsvButton({
  days,
  rows,
}: {
  days: (row: LeaveRequestRecord) => number;
  rows: LeaveRequestRecord[];
}) {
  return (
    <button
      className="ui-btn px-3 py-2 text-muted"
      onClick={() => {
        const header = ["ID", "AGENT", "TYPE", "FROM", "TO", "DAYS", "STATUS"];
        const body = rows.map((row) =>
          [
            leaveDisplayId(row.id),
            row.user.name,
            LEAVE_TYPE_LABELS[row.leaveType],
            row.startDate,
            row.endDate,
            String(days(row)),
            leaveHistoryStatusLabel(row.status),
          ]
            .map(csvCell)
            .join(","),
        );
        const blob = new Blob([[header.join(","), ...body].join("\n")], {
          type: "text/csv;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `leave-history-${dateKey(calendarDateInTimeZone(new Date()))}.csv`;
        link.click();
        URL.revokeObjectURL(url);
      }}
      type="button"
    >
      Export CSV
    </button>
  );
}

function csvCell(raw: string): string {
  const value = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}
