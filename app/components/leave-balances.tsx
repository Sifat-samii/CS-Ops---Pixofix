import { CalendarDays } from "lucide-react";

import { LEAVE_TYPE_LABELS } from "../../lib/hr/presenters";
import { balanceBarTone } from "../../lib/leave/domain/balance";
import {
  CALENDAR_MONTH_LABELS,
  holidayDayNumber,
  holidaysByCalendarMonth,
  isCalendarMonthPast,
  isHolidayPast,
} from "../../lib/leave/domain/holidays";
import type { LeaveBalancesBoard } from "../../lib/leave/server/leave-service";
import type { LeaveBalanceType } from "../../lib/leave/domain/display";
import { CreateHolidayButton } from "./create-holiday-button";
import { EditLeaveLimitsButton } from "./edit-leave-limits-button";
import { PageHeader } from "./page-header";
import { PresenceAvatar } from "./presence-mark";
import { RemoveCompanyHolidayButton } from "./remove-company-holiday-button";
import { UserAvatar } from "./user-avatar";

const BAR_TONE = {
  ok: "bg-success",
  warn: "bg-warning",
  low: "bg-danger",
};

const REMAINING_TONE = {
  ok: "text-text-primary",
  warn: "text-warning",
  low: "text-danger",
};

export function LeaveBalances({
  board,
  canManage = false,
}: {
  board: LeaveBalancesBoard;
  canManage?: boolean;
}) {
  const publicCount = board.holidays.filter((holiday) => holiday.kind === "PH").length;
  const companyCount = board.holidays.filter((holiday) => holiday.kind === "CH").length;

  return (
    <section>
      <PageHeader
        kicker="Leave"
        subtitle={`Leave entitlements and public holiday calendar — ${board.fiscalYearLabel}`}
        title="Balance + Holidays"
      />

      <div className="ui-panel mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-[linear-gradient(105deg,var(--accent-soft),transparent_42%)] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent shadow-sm">
              <CalendarDays aria-hidden size={18} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold tracking-tight">Holidays</h2>
                <span className="rounded-full border border-border bg-card/70 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
                  {board.holidayYear}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-muted">
                {publicCount} public holiday{publicCount === 1 ? "" : "s"}
                <span className="text-muted/50"> &middot; </span>
                {companyCount} company closure{companyCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div aria-label="Holiday legend" className="flex items-center gap-2 rounded-lg border border-border/80 bg-background/45 px-2 py-1.5 text-[10px] font-semibold tracking-wide text-muted uppercase">
              <span className="rounded bg-success/15 px-1.5 py-0.5 text-success">PH</span>
              Public
              <span aria-hidden className="h-3 w-px bg-border" />
              <span className="rounded bg-warning/15 px-1.5 py-0.5 text-warning">CH</span>
              Company
            </div>
            {canManage ? <CreateHolidayButton /> : null}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 sm:p-4 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
          {holidaysByCalendarMonth(board.holidays).map((items, monthIndex) => {
            const isCurrentMonth =
              board.today.startsWith(
                `${board.holidayYear}-${String(monthIndex + 1).padStart(2, "0")}`,
              );
            const isPastMonth = isCalendarMonthPast(monthIndex, board.today);
            const monthLabel = CALENDAR_MONTH_LABELS[monthIndex];
            return (
              <div
                aria-current={isCurrentMonth ? "date" : undefined}
                className={`flex min-h-44 flex-col rounded-xl border px-2 py-2 ${
                  isCurrentMonth
                    ? "border-accent/40 bg-accent/8 shadow-[inset_0_0_0_1px_rgb(59_130_246_/_0.12)]"
                    : "border-border/80 bg-background/40 hover:border-accent/25 hover:bg-accent/[0.025]"
                }`}
                key={monthLabel}
              >
                <div className="mb-2 flex items-center justify-between gap-1">
                  <p
                    className={`text-[11px] font-semibold tracking-[0.14em] uppercase ${
                      isPastMonth ? "text-muted/45" : "text-text-primary"
                    }`}
                  >
                    {monthLabel}
                  </p>
                  {isCurrentMonth ? (
                    <span className="rounded-full bg-accent/20 px-1.5 py-px text-[9px] font-semibold tracking-wide text-accent uppercase">
                      Now
                    </span>
                  ) : items.length > 0 ? (
                    <span className="text-[10px] tabular-nums text-muted/70">
                      {items.length}
                    </span>
                  ) : null}
                </div>
                {items.length === 0 ? (
                  <p className="mt-4 text-center text-[11px] text-muted/35">—</p>
                ) : (
                  <div className="space-y-1.5">
                    {items.map((holiday) => {
                      const past = isHolidayPast(holiday.date, board.today);
                      return (
                        <article
                          className={`rounded-lg border px-1.5 py-1.5 ${
                            past
                              ? "border-border/60 bg-elevated/40 opacity-70"
                              : holiday.kind === "CH"
                                ? "border-warning/20 bg-warning/5"
                                : "border-success/20 bg-success/[0.045]"
                          }`}
                          key={`${holiday.kind}:${holiday.date}`}
                          title={past ? `Past · ${holiday.name}` : holiday.name}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`text-[13px] leading-none font-semibold tabular-nums ${
                                past ? "text-muted" : "text-text-primary"
                              }`}
                            >
                              {holidayDayNumber(holiday.date)}
                            </span>
                            <span className="flex min-w-0 flex-wrap items-center justify-end gap-0.5">
                              <span
                                className={`rounded px-1 py-px text-[9px] font-semibold tracking-wide ${
                                  holiday.kind === "CH"
                                    ? "bg-warning/15 text-warning"
                                    : "bg-success/15 text-success"
                                }`}
                              >
                                {holiday.kind}
                              </span>
                              {past ? (
                                <span className="rounded bg-elevated px-1 py-px text-[9px] font-semibold tracking-wide text-muted">
                                  Past
                                </span>
                              ) : null}
                              {canManage && holiday.kind === "CH" ? (
                                <RemoveCompanyHolidayButton
                                  date={holiday.date}
                                  name={holiday.name}
                                />
                              ) : null}
                            </span>
                          </div>
                          <p
                            className={`mt-1 line-clamp-2 text-[11px] leading-4 ${
                              past ? "text-muted/80" : "text-muted"
                            }`}
                          >
                            {holiday.name}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="ui-panel">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight">Leave Balances</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              {canManage
                ? board.rows.length === 0
                  ? "Active CS executives only"
                  : `${board.rows.length} active CS executive${board.rows.length === 1 ? "" : "s"} · ${board.fiscalYearLabel}`
                : `Your entitlements · ${board.fiscalYearLabel}`}
            </p>
          </div>
        </div>
        {board.rows.length === 0 ? (
          <div className="grid min-h-72 place-items-center p-8 text-center">
            <div>
              <h3 className="text-lg font-semibold">
                {canManage ? "No executives to show" : "No leave balance to show"}
              </h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted">
                {canManage
                  ? "Balances list active CS Executives only."
                  : "Your leave entitlements will appear here."}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th className="min-w-56 px-4 py-3">Agent</th>
                  {board.rows[0]?.buckets.map((bucket) => (
                    <th className="min-w-44 px-4 py-3" key={bucket.type}>
                      {LEAVE_TYPE_LABELS[bucket.type]}
                    </th>
                  ))}
                  {canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {board.rows.map((row) => (
                  <tr className="border-t border-border" key={row.userId}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <PresenceAvatar pipSize="md" userId={row.userId}>
                          <UserAvatar className="h-9 w-9 rounded-full text-[11px]" name={row.name} size={36} userId={row.userId} />
                        </PresenceAvatar>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold tracking-tight">
                            {row.name}
                          </p>
                          <p className="truncate text-[11px] text-muted">
                            {row.designation}
                            <span className="text-muted/50"> · </span>
                            {row.employeeId}
                          </p>
                        </div>
                      </div>
                    </td>
                    {row.buckets.map((bucket) => {
                      const tone = balanceBarTone(
                        bucket.remaining,
                        bucket.entitlement,
                      );
                      const remainingPercent =
                        bucket.entitlement === 0
                          ? 0
                          : Math.min(
                              100,
                              (bucket.remaining / bucket.entitlement) * 100,
                            );
                      return (
                        <td className="px-4 py-3" key={bucket.type}>
                          <div className="flex items-baseline justify-between gap-3">
                            <p
                              className={`text-[13px] font-semibold tabular-nums ${REMAINING_TONE[tone]}`}
                            >
                              {bucket.remaining}
                              <span className="ml-1 text-[11px] font-medium text-muted">
                                remaining
                              </span>
                            </p>
                            <p className="text-[11px] tabular-nums text-muted">
                              {bucket.used}/{bucket.entitlement}
                            </p>
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-elevated">
                            <div
                              className={`h-2 rounded-full ${BAR_TONE[tone]}`}
                              style={{ width: `${remainingPercent}%` }}
                            />
                          </div>
                        </td>
                      );
                    })}
                    {canManage ? (
                      <td className="px-4 py-3 text-right">
                        <EditLeaveLimitsButton
                          employeeId={row.employeeId}
                          limits={Object.fromEntries(
                            row.buckets.map((bucket) => [bucket.type, bucket.entitlement]),
                          ) as Record<LeaveBalanceType, number>}
                          name={row.name}
                          userId={row.userId}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
