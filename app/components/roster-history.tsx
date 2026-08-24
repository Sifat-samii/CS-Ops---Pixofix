import Link from "next/link";
import { CalendarDays, CheckCircle2, ChevronRight, Users } from "lucide-react";

import { isWeeklyHolidayDate, parseDateKey } from "../../lib/hr/calendar";
import { formatCalendarDay, formatShiftRange, formatWeekNumber, formatWeekRange } from "../../lib/hr/presenters";
import { formatOvertimeHours, overtimePersonShiftKey } from "../../lib/overtime/domain/hours";
import { weekDayKeys, type RosterHistoryRecord, type RosterSlotRecord } from "../../lib/roster/server/roster-service";
import { PageHeader } from "./page-header";
import { UserAvatar } from "./user-avatar";

type ShiftColumn = Pick<RosterSlotRecord, "shiftId" | "shiftName" | "shiftStartTime" | "shiftEndTime">;

function historyWeeks(weeks: RosterHistoryRecord[]) {
  return [...weeks].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

function historyShifts(week: RosterHistoryRecord): ShiftColumn[] {
  const shifts = new Map<string, ShiftColumn>();
  for (const slot of week.slots) {
    if (!shifts.has(slot.shiftId)) shifts.set(slot.shiftId, slot);
  }
  return [...shifts.values()].sort((a, b) => a.shiftStartTime.localeCompare(b.shiftStartTime) || a.shiftName.localeCompare(b.shiftName));
}

function WeekNavItem({ selected, week }: { selected: boolean; week: RosterHistoryRecord }) {
  const month = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseDateKey(week.weekStart));
  const teamMembers = new Set(week.slots.map((slot) => slot.userId)).size;
  return <Link aria-current={selected ? "page" : undefined} className={`group flex min-w-[10.625rem] shrink-0 flex-1 items-center gap-4 rounded-xl border px-3 py-3 transition ${selected ? "border-accent/45 bg-accent/10 shadow-sm" : "border-transparent hover:border-border hover:bg-[var(--hover-fill)]"}`} href={`/roster/history?week=${week.id}`}>
    <span className={`shrink-0 text-sm font-semibold ${selected ? "text-accent" : "text-text-primary"}`}>{formatWeekNumber(week)}</span>
    <span className="shrink-0 border-l border-border pl-4 text-xs font-medium text-muted">{month}</span>
    <span className="shrink-0 text-xs text-muted">{formatWeekRange(week.weekStart, week.weekEnd)}</span>
    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted"><CalendarDays aria-hidden className="h-3.5 w-3.5" />{week.slots.length} assignments</span>
    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted"><Users aria-hidden className="h-3.5 w-3.5" />{teamMembers} team members</span>
    <span className="ui-pill ml-auto shrink-0 bg-success/10 text-success">Published</span>
    <ChevronRight aria-hidden className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${selected ? "text-accent" : "text-muted"}`} />
  </Link>;
}

function RosterCell({ date, leaveKeys, overtimeByKey, slots }: { date: string; leaveKeys: Set<string>; overtimeByKey: Map<string, number>; slots: RosterSlotRecord[] }) {
  if (slots.length === 0) return <span className="text-xs text-muted/45">—</span>;
  return <div className="space-y-1.5">{slots.map((slot) => {
    const leave = leaveKeys.has(`${slot.userId}:${date}`);
    const overtime = overtimeByKey.get(overtimePersonShiftKey(slot.userId, date, slot.shiftId));
    return <div className={`rounded-lg border px-2.5 py-2 shadow-[inset_0_1px_0_rgb(255_255_255_/_0.03)] transition hover:border-accent/35 hover:bg-accent/[0.035] ${leave ? "border-warning/35 bg-warning/8" : overtime ? "border-warning/30 bg-warning/6" : "border-border/70 bg-background/35"}`} key={slot.id}>
      <div className="flex min-w-0 items-center gap-2"><UserAvatar className="h-5 w-5 rounded-full text-[7px] shadow-sm" name={slot.user.name} size={20} userId={slot.user.id} /><span className="truncate text-xs font-medium">{slot.user.name}</span></div>
      {(leave || overtime) ? <div className="mt-1 flex flex-wrap gap-1 pl-6.5 text-[9px] font-semibold uppercase">{leave ? <span className="text-warning">On leave</span> : null}{overtime ? <span className="text-warning">OT {formatOvertimeHours(overtime)}h</span> : null}</div> : null}
    </div>;
  })}</div>;
}

function RosterTable({ week }: { week: RosterHistoryRecord }) {
  const days = weekDayKeys(week.weekStart);
  const shifts = historyShifts(week);
  const slotsByCell = new Map<string, RosterSlotRecord[]>();
  for (const slot of week.slots) {
    const key = `${slot.workDate}:${slot.shiftId}`;
    slotsByCell.set(key, [...(slotsByCell.get(key) ?? []), slot]);
  }
  const leaveKeys = new Set(week.approvedLeaveKeys);
  const overtimeByKey = new Map(week.approvedOvertime.map((entry) => [overtimePersonShiftKey(entry.userId, entry.workDate, entry.shiftId), entry.extraMinutes]));
  const holidayNames = new Map(week.companyHolidays.map((holiday) => [holiday.date, holiday.name]));
  const weeklyWorkingDates = new Set(week.weeklyHolidayWorkingDates);

  return <section className="ui-panel mt-6 overflow-hidden">
    <div className="flex flex-col gap-3 border-b border-border bg-[linear-gradient(120deg,var(--accent-soft),transparent_58%)] px-4 py-4 sm:flex-row sm:items-start sm:justify-between"><div><div className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">Archived roster</div><h2 className="mt-1 text-lg font-semibold tracking-tight">{formatWeekNumber(week)}</h2><p className="mt-1 text-sm text-muted">{formatWeekRange(week.weekStart, week.weekEnd)} · Published assignments by date and shift.</p></div><span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-success/25 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success"><CheckCircle2 aria-hidden className="h-3.5 w-3.5" />Published · Read-only</span></div>
    {shifts.length === 0 ? <div className="ui-panel-dashed min-h-48"><div><h3 className="text-base font-semibold">No assignments published</h3><p className="mt-1 text-sm text-muted">This week was published without any roster slots.</p></div></div> : <div className="overflow-x-auto">
      <table className="w-full min-w-[62rem] border-collapse text-left text-sm">
        <thead className="sticky top-0 z-20 bg-elevated/80 text-xs text-muted backdrop-blur"><tr><th className="sticky left-0 z-10 min-w-44 border-b border-border bg-elevated/90 px-4 py-3 font-semibold uppercase tracking-[0.1em]">Date</th>{shifts.map((shift) => <th className="min-w-52 border-b border-l border-border px-4 py-3 font-semibold first:border-l-0" key={shift.shiftId}><span className="block text-text-primary">{shift.shiftName}</span><span className="mt-0.5 block text-[10px] font-normal text-muted">{formatShiftRange(shift.shiftStartTime, shift.shiftEndTime)}</span></th>)}</tr></thead>
        <tbody>{days.map((date) => {
          const companyHoliday = holidayNames.get(date);
          const closed = companyHoliday !== undefined || isWeeklyHolidayDate(parseDateKey(date), weeklyWorkingDates);
          return <tr className="group border-b border-border/70 transition-colors hover:bg-accent/[0.025] last:border-0" key={date}>
            <th className={`sticky left-0 z-10 border-r border-border px-4 py-3 align-top ${closed ? "bg-danger/8" : "bg-card group-hover:bg-[var(--hover-fill)]"}`} scope="row"><div className="flex items-center gap-2"><CalendarDays aria-hidden className={`h-4 w-4 ${closed ? "text-danger" : "text-accent"}`} /><div><span className="block font-semibold text-text-primary">{formatCalendarDay(date)}</span><span className="mt-0.5 block text-[10px] font-normal text-muted">{date}</span></div></div>{closed ? <span className="mt-2 inline-flex rounded bg-danger/12 px-1.5 py-0.5 text-[10px] font-semibold text-danger">{companyHoliday ?? "Weekly holiday"}</span> : null}</th>
            {shifts.map((shift) => <td className={`border-l border-border/70 px-3 py-3 align-top ${closed ? "bg-danger/5" : "bg-surface/20 group-hover:bg-accent/[0.018]"}`} key={shift.shiftId}>{closed ? <span className="text-xs font-medium text-danger/70">Closed</span> : <RosterCell date={date} leaveKeys={leaveKeys} overtimeByKey={overtimeByKey} slots={slotsByCell.get(`${date}:${shift.shiftId}`) ?? []} />}</td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}

function WeekArchive({ week }: { week: RosterHistoryRecord }) {
  return <section className="min-w-0"><RosterTable week={week} /></section>;
}

export function RosterHistory({ months, selected, selectedMonth, weeks }: { months: string[]; selected: RosterHistoryRecord | null; selectedMonth: string | null; weeks: RosterHistoryRecord[] }) {
  const orderedWeeks = historyWeeks(weeks);
  return <section>
    <PageHeader kicker="Roster" subtitle="Browse completed, published schedules. History is retained as a read-only record." title="Roster history" />
    {orderedWeeks.length === 0 ? <div className="ui-panel-dashed"><div><CalendarDays aria-hidden className="mx-auto h-6 w-6 text-muted" /><h2 className="mt-3 text-lg font-semibold">No past rosters yet</h2><p className="mt-2 max-w-md text-sm leading-6 text-muted">A published schedule moves here after its week has ended.</p></div></div> : <>
      <section aria-label="Roster history navigator" className="ui-panel mb-6 overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-border bg-elevated/20 px-4 py-4 lg:flex-row lg:items-end lg:justify-between">
          <div><div className="flex items-center gap-2"><h2 className="text-sm font-semibold">Past rosters</h2><span className="ui-pill bg-elevated text-muted">{orderedWeeks.length}</span></div><p className="mt-1 text-xs leading-5 text-muted">Use filters or scroll to choose a published week.</p></div>
          <form className="grid grid-cols-2 gap-2 sm:flex sm:items-end" method="get">
            <label className="grid gap-1 text-[11px] font-medium text-muted">Month<select className="ui-field h-9 min-w-36 px-2 text-sm" defaultValue={selectedMonth ?? ""} name="month"><option value="">All months</option>{months.map((month) => <option key={month} value={month}>{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(parseDateKey(`${month}-01`))}</option>)}</select></label>
            <label className="grid gap-1 text-[11px] font-medium text-muted">Week<select className="ui-field h-9 min-w-44 px-2 text-sm" defaultValue={selected?.id ?? ""} name="week">{orderedWeeks.map((week) => <option key={week.id} value={week.id}>{formatWeekNumber(week)} · {formatWeekRange(week.weekStart, week.weekEnd)}</option>)}</select></label>
            <button className="ui-btn ui-btn-primary col-span-2 h-9 px-3 sm:col-span-1" type="submit">View roster</button>
          </form>
        </div>
        <nav aria-label="Roster history weeks" className="flex gap-2 overflow-x-auto p-3 pb-4 [scrollbar-color:var(--border)_transparent]">
          {orderedWeeks.map((week) => <WeekNavItem key={week.id} selected={selected?.id === week.id} week={week} />)}
        </nav>
      </section>
      {selected ? <WeekArchive week={selected} /> : <div className="ui-panel-dashed"><div><h2 className="text-lg font-semibold">Week not found</h2><p className="mt-2 text-sm text-muted">Choose a week from the archive above.</p></div></div>}
    </>}
  </section>;
}