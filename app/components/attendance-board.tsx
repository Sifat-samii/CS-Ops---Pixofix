"use client";

import {
  AlarmClock,
  FileText,
  RefreshCw,
  TimerReset,
  UserCheck,
  UserX,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import type { AttendanceStatus } from "../../lib/attendance/domain/status";
import type { AttendanceBoard } from "../../lib/attendance/server/attendance-service";
import {
  ATTENDANCE_STATUS_LABELS,
  formatCalendarDay,
} from "../../lib/hr/presenters";
import { PageHeader } from "./page-header";
import { PresenceAvatar } from "./presence-mark";
import { UserAvatar } from "./user-avatar";

const unavailable = "—";

const STATUS_PILL: Record<AttendanceStatus, string> = {
  PRESENT: "border-success/30 bg-success/10 text-success",
  ABSENT: "border-danger/30 bg-danger/10 text-danger",
  LEAVE: "border-accent/30 bg-accent/10 text-accent",
};

const TAG_PILL = {
  late: "border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300",
  leftEarly: "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  overtime: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  leave: "border-accent/30 bg-accent/10 text-accent",
  default: "border-border bg-elevated text-muted",
};

export function AttendanceBoardView({ board }: { board: AttendanceBoard }) {
  const viewingToday = board.from === board.today && board.to === board.today;
  const dayLabel =
    board.from === board.to
      ? formatCalendarDay(board.from)
      : `${formatCalendarDay(board.from)} – ${formatCalendarDay(board.to)}`;
  const peopleLabel =
    board.from === board.to
      ? board.rows.length === 1
        ? "person"
        : "people"
      : board.rows.length === 1
        ? "row"
        : "rows";

  return (
    <section>
      <PageHeader
        kicker="Attendance"
        subtitle={`${viewingToday ? `Today · ${dayLabel}` : dayLabel}. Monitor who is rostered, present, absent, or on leave. Idle and overtime are not captured yet.`}
        title="Day board"
      />
      {viewingToday ? null : (
        <Link
          className="mb-4 inline-flex text-sm font-medium text-accent hover:underline"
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

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <CountCard
            icon={UserCheck}
            label="Present"
            tone="text-success"
            value={board.counts.present}
          />
          <CountCard
            icon={AlarmClock}
            label="Late"
            tone="text-warning/80"
            value={board.counts.late}
          />
          <CountCard
            icon={UserX}
            label="Absent"
            tone="text-danger"
            value={board.counts.absent}
          />
          <CountCard
            icon={FileText}
            label="On leave"
            tone="text-accent"
            value={board.counts.leave}
          />
          <CountCard
            icon={TimerReset}
            label="Early leave"
            tone="text-warning/80"
            value={board.counts.earlyLeave}
          />
          <CountCard
            icon={Zap}
            label="OT"
            muted
            tone="text-violet-600 dark:text-violet-300"
            value={0}
          />
        </div>
        <RefreshButton />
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
        <section className="ui-panel overflow-hidden p-0">
          <div className="flex flex-col justify-between gap-2 border-b border-border bg-elevated/30 px-5 py-3 sm:flex-row sm:items-center sm:px-6">
            <p className="text-sm text-muted">
              Showing{" "}
              <span className="font-semibold text-text-primary">
                {board.rows.length}
              </span>{" "}
              {peopleLabel}
            </p>
            <p className="text-xs text-muted">
              Idle stays blank until time tracking exists.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="ui-table min-w-[84rem] table-fixed">
              <colgroup>
                <col className="w-[15rem]" />
                <col className="w-[7.5rem]" />
                <col className="w-[7.5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[6.5rem]" />
                <col className="w-[13rem]" />
                <col className="w-[6rem]" />
                <col className="w-[7.5rem]" />
              </colgroup>
              <thead className="sticky top-0 bg-card text-xs tracking-[0.12em] text-muted uppercase">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Login</th>
                  <th className="px-4 py-3">Sign-off</th>
                  <th className="px-4 py-3">Late</th>
                  <th className="px-4 py-3">Left early</th>
                  <th className="px-4 py-3">Break</th>
                  <th className="px-4 py-3">Busy</th>
                  <th className="px-4 py-3">Tags</th>
                  <th className="px-4 py-3">Idle</th>
                  <th className="px-4 py-3">Worked Hours</th>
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
                          <UserAvatar
                            className="h-9 w-9 rounded-full text-xs"
                            name={row.name}
                            size={36}
                            userId={row.userId}
                          />
                        </PresenceAvatar>
                        <div>
                          <p className="font-semibold">{row.name}</p>
                          <p className="text-xs text-muted">{row.employeeId}</p>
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
                    <td className="px-4 py-3 text-sm">
                      {row.breakTime || unavailable}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {row.busyTime || unavailable}
                    </td>
                    <td className="px-4 py-3">
                      {row.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.tags.map((tag) => (
                            <TagPill key={tag} tag={tag} />
                          ))}
                        </div>
                      ) : (
                        unavailable
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted/50">{unavailable}</td>
                    <td className="px-4 py-3 text-sm">
                      {row.working || unavailable}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </section>
  );
}

function TagPill({ tag }: { tag: string }) {
  const className = tag.startsWith("Late ")
    ? TAG_PILL.late
    : tag.startsWith("Left early ")
      ? TAG_PILL.leftEarly
      : tag.startsWith("Overtime ") || tag.startsWith("OT ")
        ? TAG_PILL.overtime
        : tag === "On leave"
          ? TAG_PILL.leave
          : TAG_PILL.default;

  return <span className={`ui-pill border ${className}`}>{tag}</span>;
}

function CountCard({
  icon: Icon,
  label,
  muted,
  tone,
  value,
}: {
  icon: typeof UserCheck;
  label: string;
  muted?: boolean;
  tone: string;
  value: number;
}) {
  return (
    <article
      aria-label={`${label} ${value}`}
      className={`inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 ${
        muted ? "opacity-70" : ""
      }`}
      title={muted ? "Not tracked yet" : undefined}
    >
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-md bg-elevated ${tone}`}
      >
        <Icon aria-hidden size={13} />
      </span>
      <span className={`text-sm font-bold tabular-nums leading-none ${tone}`}>
        {value}
      </span>
      <span className="text-[11px] font-medium text-muted">{label}</span>
    </article>
  );
}

function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      className="ui-btn px-3 py-2 text-muted"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      type="button"
    >
      <RefreshCw
        aria-hidden
        className={pending ? "animate-spin" : undefined}
        size={16}
      />
      Refresh
    </button>
  );
}
