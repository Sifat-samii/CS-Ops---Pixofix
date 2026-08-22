"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type { AttendanceStatus } from "../../lib/attendance/domain/status";
import type { AttendanceBoard } from "../../lib/attendance/server/attendance-service";
import {
  ATTENDANCE_STATUS_LABELS,
  formatCalendarDay,
} from "../../lib/hr/presenters";
import {
  avatarColor,
  personInitials,
} from "../../lib/team/server/presenters";
import { PageHeader } from "./page-header";
import { PresenceAvatar } from "./presence-mark";

const unavailable = "—";

const STATUS_PILL: Record<AttendanceStatus, string> = {
  PRESENT: "border-success/30 bg-success/10 text-success",
  ABSENT: "border-danger/30 bg-danger/10 text-danger",
  LEAVE: "border-accent/30 bg-accent/10 text-accent",
};

export function AttendanceBoardView({ board }: { board: AttendanceBoard }) {
  const viewingToday = board.from === board.today && board.to === board.today;
  const dayLabel =
    board.from === board.to
      ? formatCalendarDay(board.from)
      : `${formatCalendarDay(board.from)} – ${formatCalendarDay(board.to)}`;

  return (
    <section>
      <PageHeader
        actions={<RefreshButton />}
        kicker="Attendance"
        subtitle={`${viewingToday ? `Today · ${dayLabel}` : dayLabel}. Monitor who is rostered, present, absent, or on leave. Idle and overtime are not captured yet.`}
        title="Attendance"
      />
      {viewingToday ? null : (
        <Link
          className="-mt-4 mb-6 inline-flex text-sm font-medium text-accent hover:underline"
          href="/attendance"
        >
          Back to today
        </Link>
      )}

      {board.companyHolidayName ? (
        <p className="mb-4 rounded-xl border border-accent/25 bg-accent/8 px-4 py-3 text-sm text-accent">
          Company holiday: {board.companyHolidayName}
        </p>
      ) : board.weeklyHolidayName ? (
        <p className="mb-4 rounded-xl border border-warning/25 bg-warning/8 px-4 py-3 text-sm text-warning">
          Weekly holiday: {board.weeklyHolidayName}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <CountPill
          className="border-success/30 bg-success/10 text-success"
          label="Present"
          value={board.counts.present}
        />
        <CountPill
          className="border-warning/20 bg-warning/10 text-warning/80"
          label="Late"
          value={board.counts.late}
        />
        <CountPill
          className="border-danger/30 bg-danger/10 text-danger"
          label="Absent"
          value={board.counts.absent}
        />
        <CountPill
          className="border-accent/30 bg-accent/10 text-accent"
          label="On leave"
          value={board.counts.leave}
        />
        <CountPill
          className="border-warning/20 bg-warning/10 text-warning/80"
          label="Early leave"
          value={board.counts.earlyLeave}
        />
        <CountPill
          className="border-accent/20 bg-accent/10 text-accent/80"
          label="OT"
          muted
          value={0}
        />
      </div>

      <div className="mt-5 mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          Showing{" "}
          <span className="font-semibold text-text-primary">{board.rows.length}</span>{" "}
          {board.from === board.to
            ? board.rows.length === 1
              ? "person"
              : "people"
            : board.rows.length === 1
              ? "row"
              : "rows"}
        </p>
        <p className="text-xs text-muted">
          Idle stays blank until time tracking exists.
        </p>
      </div>

      {board.rows.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No one to show</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              {board.companyHolidayName
                ? "This day is a company holiday. Attendance is not taken."
                : board.weeklyHolidayName
                  ? "This day is a weekly holiday. Attendance is not taken."
                  : "Attendance lists people who are rostered or on approved leave."}
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table min-w-[64rem]">
            <thead className="sticky top-0 bg-card text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Login</th>
                <th className="px-4 py-3">Sign-off</th>
                <th className="px-4 py-3">Late</th>
                <th className="px-4 py-3">Left early</th>
                <th className="px-4 py-3">Idle</th>
                <th className="px-4 py-3">Break</th>
                <th className="px-4 py-3">Busy</th>
                <th className="px-4 py-3">Working</th>
                <th className="px-4 py-3">Tags</th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((row) => (
                <tr
                  className="border-t border-border"
                  key={`${row.userId}:${row.workDate}`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <PresenceAvatar
                        pipSize="md"
                        userId={viewingToday ? row.userId : ""}
                      >
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
                          style={{ background: avatarColor(row.name) }}
                        >
                          {personInitials(row.name)}
                        </span>
                      </PresenceAvatar>
                      <div>
                        <p className="font-semibold">{row.name}</p>
                        <p className="text-xs text-muted">
                          {row.employeeId}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {row.shiftName ? (
                      <span className="rounded-md bg-white/8 px-2 py-1 text-xs font-medium">
                        {row.shiftName}
                      </span>
                    ) : (
                      unavailable
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`ui-pill border ${STATUS_PILL[row.status]}`}
                    >
                      {ATTENDANCE_STATUS_LABELS[row.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.loginAt || unavailable}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.signOffAt || unavailable}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.lateAt || unavailable}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.leftEarlyAt || unavailable}
                  </td>
                  <td className="px-4 py-3 text-muted/50">{unavailable}</td>
                  <td className="px-4 py-3 text-sm">
                    {row.breakTime || unavailable}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.busyTime || unavailable}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.working || unavailable}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.tags.length > 0 ? row.tags.join(", ") : unavailable}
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

function CountPill({
  className,
  label,
  muted,
  value,
}: {
  className: string;
  label: string;
  muted?: boolean;
  value: number;
}) {
  return (
    <span
      className={`ui-pill border ${className} ${
        muted ? "opacity-70" : ""
      }`}
      title={muted ? "Not tracked yet" : undefined}
    >
      {label} {value}
    </span>
  );
}

function RefreshButton() {
  const router = useRouter();
  return (
    <button
      className="ui-btn px-3 py-2 text-muted"
      onClick={() => router.refresh()}
      type="button"
    >
      <RefreshCw aria-hidden size={16} />
      Refresh
    </button>
  );
}
