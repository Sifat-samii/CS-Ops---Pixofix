"use client";

import {
  AlarmClock,
  CalendarCheck2,
  CalendarDays,
  Coffee,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock3,
  FileText,
  Gauge,
  TimerReset,
  UserCheck,
  UserX,
  Zap,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { formatDurationMinutes } from "../../lib/attendance/domain/clock";
import type { AttendanceStatus } from "../../lib/attendance/domain/status";
import type {
  MonthlyAttendanceDayDetail,
  MonthlyAttendancePerson,
  MonthlyAttendanceRecord,
} from "../../lib/attendance/server/attendance-service";
import { AttendanceDayPicker } from "./attendance-day-picker";
import { PageHeader } from "./page-header";

const statusStyle = {
  PRESENT: "bg-success/14 text-success ring-success/25",
  ABSENT: "bg-danger/12 text-danger ring-danger/25",
  LEAVE: "bg-amber-500/14 text-amber-700 ring-amber-500/25 dark:text-amber-300",
} as const;

const statusLabel = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LEAVE: "Approved leave",
} as const;

export function AttendanceRecord({ record }: { record: MonthlyAttendanceRecord }) {
  const [selectedPerson, setSelectedPerson] = useState<MonthlyAttendancePerson | null>(null);
  const [summaryExpanded, setSummaryExpanded] = useState(true);
  const previousMonth = shiftMonth(record.month, -1);
  const nextMonth = shiftMonth(record.month, 1);
  const currentMonth = dhakaMonth();
  const hasCurrentMonth = record.month === currentMonth;
  const attendanceRate = rate(record.totals.present, record.totals.absent);
  const drawerHandleRow = Math.max(0, Math.floor((record.people.length - 1) / 2));

  return (
    <section>
      <PageHeader
        actions={
          <div className="flex items-center gap-2">
            <Link aria-label="Previous month" className="ui-icon-btn" href={`/attendance/history?month=${previousMonth}`}><ChevronLeft aria-hidden size={16} /></Link>
            <Link aria-label="Next month" className="ui-icon-btn" href={`/attendance/history?month=${nextMonth}`}><ChevronRight aria-hidden size={16} /></Link>
            <AttendanceDayPicker initialDate={dhakaDate()} />
          </div>
        }
        kicker="Attendance"
        subtitle="Monthly attendance record for payroll review. Attendance rate excludes approved leave days."
        title="Attendance Record"
      />

      <section className="ui-panel mb-5 overflow-hidden p-0">
        <div className="flex flex-col justify-between gap-5 border-b border-border bg-linear-to-r from-accent/[0.10] via-accent/[0.035] to-transparent px-5 py-5 sm:px-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-white shadow-md shadow-accent/20"><CalendarDays aria-hidden size={20} /></span>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold tracking-tight text-text-primary">{record.monthLabel}</h2>{hasCurrentMonth ? <span className="rounded-full bg-success/12 px-2 py-0.5 text-[10px] font-bold tracking-wide text-success uppercase">In progress</span> : null}</div>
              <p className="mt-1 text-xs text-muted">{formatDateRange(record.from, record.to)}</p>
            </div>
          </div>
          {!hasCurrentMonth ? <Link className="ui-btn px-3 py-2 text-xs" href={`/attendance/history?month=${currentMonth}`}>Current month</Link> : null}
        </div>
        <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <Metric icon={UserCheck} label="Present days" tone="text-success" value={record.totals.present} />
          <Metric icon={UserX} label="Absent days" tone="text-danger" value={record.totals.absent} />
          <Metric icon={FileText} label="Approved leave" tone="text-amber-600 dark:text-amber-300" value={record.totals.leave} />
          <Metric icon={Clock3} label="Clocked time" tone="text-accent" value={formatDurationMinutes(record.totals.clockedMinutes)} />
        </div>
        <div className="flex flex-col gap-2 border-t border-border bg-elevated/30 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="text-muted">{record.people.length} executives · {record.totals.recordedDays} attendance entries recorded</span>
          <span className="font-semibold text-text-primary">Team attendance <span className={rateTone(attendanceRate)}>{attendanceRate === null ? "Not available" : `${attendanceRate}%`}</span></span>
        </div>
      </section>

      <section className="ui-panel overflow-hidden p-0">
        <div className="flex flex-col justify-between gap-4 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div><h2 className="text-base font-semibold text-text-primary">Monthly employee record</h2><p className="mt-1 text-sm text-muted">Select an employee row to inspect their complete monthly attendance.</p></div>
          <div aria-label="Attendance status legend" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted"><Legend status="PRESENT" label="Present" /><Legend status="ABSENT" label="Absent" /><Legend status="LEAVE" label="Leave" /><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-elevated ring-1 ring-border" />No record</span></div>
        </div>

        {record.people.length ? (
          <div className="overflow-x-auto">
            <table className={`${summaryExpanded ? "min-w-[1400px]" : "min-w-[1180px]"} w-full border-separate border-spacing-0 text-left`}>
              <caption className="sr-only">Attendance details for {record.monthLabel}. Select a row for employee details.</caption>
              <thead className="text-[10px] font-semibold tracking-[0.11em] text-muted uppercase">
                <tr className="bg-card">
                  <th className="sticky left-0 z-30 border-b border-r border-border bg-card px-5 py-2.5" rowSpan={2}>Employee</th>
                  {summaryExpanded ? <th className="border-b border-r border-border bg-elevated/40 px-3 py-2 text-center text-[9px] tracking-[0.14em]" colSpan={6}>Monthly summary</th> : null}
                  <th className="border-b border-border bg-accent/[0.035] px-3 py-2 text-left text-[9px] tracking-[0.14em]" colSpan={record.days.length}>Daily record · {record.monthLabel}</th>
                </tr>
                <tr className="bg-elevated/65">
                  {summaryExpanded ? <>
                    <th className="border-b border-border px-3 py-3 text-center">Present</th>
                    <th className="border-b border-border px-3 py-3 text-center">Absent</th>
                    <th className="border-b border-border px-3 py-3 text-center">Leave</th>
                    <th className="border-b border-border px-3 py-3 text-center text-fuchsia-600 dark:text-fuchsia-300">Late</th>
                    <th className="border-b border-border px-3 py-3 text-center">Rate</th>
                    <th className="border-b border-r border-border px-3 py-3 text-center">Worked</th>
                  </> : null}
                  {record.days.map((day) => <DayHeader day={day} key={day} />)}
                </tr>
              </thead>
              <tbody>
                {record.people.map((person, personIndex) => (
                  <tr
                    aria-label={`View ${person.name}'s attendance for ${record.monthLabel}`}
                    className="group cursor-pointer outline-none transition-colors hover:bg-hover-fill/65 focus-visible:bg-accent/[0.06] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                    key={person.userId}
                    onClick={() => setSelectedPerson(person)}
                    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedPerson(person); } }}
                    role="button"
                    tabIndex={0}
                  >
                    <td className="sticky left-0 z-10 min-w-64 border-b border-r border-border bg-card px-5 py-3.5 transition-colors group-hover:bg-hover-fill group-focus-visible:bg-accent/[0.06]">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/12 text-xs font-bold text-accent ring-1 ring-accent/10">{initials(person.name)}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{person.name}</span><span className="mt-0.5 block font-mono text-[11px] text-muted">#{person.employeeId}</span></span>
                        <ChevronRight aria-hidden className="text-muted/50 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" size={15} />
                      </div>
                      {!summaryExpanded && personIndex === drawerHandleRow ? <SummaryDrawerHandle expanded={false} onToggle={() => setSummaryExpanded(true)} /> : null}
                    </td>
                    {summaryExpanded ? <>
                      <Count tone="success" value={person.present} />
                      <Count tone="danger" value={person.absent} />
                      <Count tone="warning" value={person.leave} />
                      <Count tone="late" value={person.lateDays} />
                      <RateCell value={person.attendanceRate} />
                      <td className="relative border-b border-r border-border px-3 py-3 text-center"><span className="block text-xs font-semibold text-text-primary">{person.workingMinutes ? formatDurationMinutes(person.workingMinutes) : "—"}</span><span className="mt-0.5 block text-[9px] text-muted">{person.present && person.workingMinutes ? `${formatDurationMinutes(Math.round(person.workingMinutes / person.present))}/day` : "No average"}</span>{personIndex === drawerHandleRow ? <SummaryDrawerHandle expanded onToggle={() => setSummaryExpanded(false)} /> : null}</td>
                    </> : null}
                    {record.days.map((day) => <StatusCell day={day} key={day} status={person.days[day]} />)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid min-h-64 place-items-center px-6 text-center"><div><CalendarDays aria-hidden className="mx-auto text-muted" size={22} /><h3 className="mt-3 text-sm font-semibold">No attendance records yet</h3><p className="mt-1 text-sm text-muted">Records appear here as attendance is captured for the selected month.</p></div></div>
        )}
        <div className="flex flex-col gap-1 border-t border-border bg-elevated/35 px-5 py-3 text-xs leading-5 text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6"><span>Select any employee for a detailed monthly view.</span><span>Final salary treatment follows company policy.</span></div>
      </section>

      {selectedPerson ? <AttendancePersonDialog onClose={() => setSelectedPerson(null)} person={selectedPerson} record={record} /> : null}
    </section>
  );
}

function AttendancePersonDialog({ onClose, person, record }: { onClose: () => void; person: MonthlyAttendancePerson; record: MonthlyAttendanceRecord }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const groupedDays = groupRecordedDays(record.days, person.dayDetails);
  const workedAverageMinutes = person.present && person.workingMinutes ? Math.round(person.workingMinutes / person.present) : 0;
  const clockedAverageMinutes = person.present && person.clockedMinutes ? Math.round(person.clockedMinutes / person.present) : 0;
  const distributionTotal = person.present + person.absent + person.leave;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/65 p-2 backdrop-blur-[3px] sm:p-3" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <div aria-labelledby="attendance-person-title" aria-modal="true" className="ui-panel my-auto max-h-[97vh] w-[min(96vw,88rem)] max-w-none overflow-y-auto p-0 shadow-2xl" ref={dialogRef} role="dialog" tabIndex={-1}>
        <div className="sticky top-0 z-30 flex items-start justify-between gap-4 border-b border-border bg-card/95 px-5 py-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-sm font-bold text-white shadow-md shadow-accent/20">{initials(person.name)}</span>
            <div className="min-w-0"><p className="text-[10px] font-bold tracking-[0.14em] text-accent uppercase">Employee attendance</p><h2 className="mt-1 truncate text-xl font-bold tracking-tight text-text-primary" id="attendance-person-title">{person.name}</h2><p className="mt-1 text-xs text-muted">#{person.employeeId} · {record.monthLabel}</p></div>
          </div>
          <button aria-label="Close employee attendance details" className="ui-icon-btn shrink-0" onClick={onClose} type="button"><X aria-hidden size={17} /></button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <DetailMetric icon={Gauge} label="Attendance rate" tone={rateTone(person.attendanceRate)} value={person.attendanceRate === null ? "Not available" : `${person.attendanceRate}%`} />
            <DetailMetric icon={UserCheck} label="Present days" note={`${person.recordedDays} total records`} tone="text-success" value={person.present} />
            <DetailMetric icon={UserX} label="Absent days" tone="text-danger" value={person.absent} />
            <DetailMetric icon={FileText} label="Approved leave" tone="text-amber-600 dark:text-amber-300" value={person.leave} />
          </div>

          <section>
            <div className="mb-3 flex items-end justify-between gap-3"><div><h3 className="text-sm font-semibold text-text-primary">Time and exception summary</h3><p className="mt-1 text-xs text-muted">Calculated from completed attendance records and active overtime entries.</p></div></div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <DetailMetric icon={AlarmClock} label="Late days" note="After 15-minute grace" tone="text-fuchsia-600 dark:text-fuchsia-300" value={person.lateDays} />
              <DetailMetric icon={TimerReset} label="Early leave days" note="Before shift end grace" tone="text-cyan-600 dark:text-cyan-300" value={person.earlyLeaveDays} />
              <DetailMetric icon={Coffee} label="Break time" note={`${person.breakDays} ${person.breakDays === 1 ? "day" : "days"} with breaks`} tone="text-amber-600 dark:text-amber-300" value={formatDurationMinutes(person.breakMinutes)} />
              <DetailMetric icon={Clock3} label="Clocked Hours" note={clockedAverageMinutes ? `${formatDurationMinutes(clockedAverageMinutes)} average/day` : "No daily average"} tone="text-accent" value={formatDurationMinutes(person.clockedMinutes)} />
              <DetailMetric icon={UserCheck} label="Worked Hours" note={workedAverageMinutes ? `${formatDurationMinutes(workedAverageMinutes)} average/day` : "After recorded breaks"} tone="text-success" value={formatDurationMinutes(person.workingMinutes)} />
              <DetailMetric icon={Zap} label="Overtime" note={`${person.overtimeDays} ${person.overtimeDays === 1 ? "day" : "days"} · pending + approved`} tone="text-violet-600 dark:text-violet-300" value={formatDurationMinutes(person.overtimeMinutes)} />
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-elevated/35 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h3 className="text-sm font-semibold text-text-primary">Attendance distribution</h3><p className="mt-1 text-xs text-muted">Approved leave is excluded from the attendance-rate calculation.</p></div><p className="text-xs font-medium text-muted">{person.recordedDays} of {record.days.length} calendar days recorded</p></div>
            <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-border/60">
              {distributionTotal ? <><span className="bg-success" style={{ width: `${(person.present / distributionTotal) * 100}%` }} /><span className="bg-danger" style={{ width: `${(person.absent / distributionTotal) * 100}%` }} /><span className="bg-amber-500" style={{ width: `${(person.leave / distributionTotal) * 100}%` }} /></> : null}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2"><DistributionItem label="Present" tone="bg-success" value={person.present} /><DistributionItem label="Absent" tone="bg-danger" value={person.absent} /><DistributionItem label="Leave" tone="bg-amber-500" value={person.leave} /><DistributionItem label="No record" tone="bg-elevated ring-1 ring-border" value={record.days.length - person.recordedDays} /></div>
          </section>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(32rem,0.78fr)]">
            <section className="overflow-hidden rounded-2xl border border-border bg-card/40 shadow-sm">
              <div className="flex flex-col gap-3 border-b border-border bg-linear-to-r from-accent/[0.07] to-elevated/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-xl bg-accent/10 text-accent"><CalendarCheck2 aria-hidden size={16} /></span><div><h3 className="text-sm font-semibold text-text-primary">Monthly calendar</h3><p className="text-[11px] text-muted">Shift and attendance details for every day</p></div></div>
                <div aria-label="Calendar exception legend" className="flex flex-wrap gap-2"><ExceptionLegend code="LT" label="Late" tone="bg-fuchsia-500" /><ExceptionLegend code="LE" label="Left early" tone="bg-cyan-500" /><ExceptionLegend code="OT" label="Overtime" tone="bg-violet-500" /></div>
              </div>
              <div className="p-3 sm:p-4">
                <div className="grid grid-cols-7 gap-1.5 text-center text-[9px] font-bold tracking-wide text-muted uppercase">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => <span className="py-1" key={label}>{label}</span>)}</div>
                <div className="mt-1 grid grid-cols-7 gap-1.5">{Array.from({ length: calendarOffset(record.days[0]) }).map((_, index) => <span aria-hidden key={`offset-${index}`} />)}{record.days.map((day) => <CalendarDay day={day} detail={person.dayDetails[day]} key={day} />)}</div>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-border bg-card/40 shadow-sm">
              <div className="flex items-center justify-between gap-4 border-b border-border bg-linear-to-r from-accent/[0.07] to-elevated/25 px-4 py-3">
                <div><h3 className="text-sm font-semibold text-text-primary">Recorded days by shift</h3><p className="mt-0.5 text-[11px] text-muted">Organized by roster shift, then by work date</p></div>
                <span className="shrink-0 rounded-full bg-accent/10 px-2.5 py-1 text-[10px] font-bold text-accent">{person.recordedDays} records</span>
              </div>
              <div className="max-h-[42rem] space-y-3 overflow-x-hidden overflow-y-auto bg-elevated/15 p-3">
                {groupedDays.length ? groupedDays.map((group) => (
                  <section className={`overflow-hidden rounded-xl border border-border border-l-2 bg-card shadow-sm ${shiftPanelTone(group.name).edge}`} key={group.key}>
                    <div className={`flex flex-col gap-3 border-b border-border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${shiftPanelTone(group.name).header}`}>
                      <div className="flex items-center gap-3"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11px] font-black ring-1 ${shiftPanelTone(group.name).badge}`}>{shiftInitials(group.name)}</span><div><p className="text-xs font-bold text-text-primary">{group.name}</p><p className="mt-0.5 text-[10px] text-muted">{group.timeLabel}</p></div></div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[9px]"><ShiftStat label="days" tone="text-accent" value={group.days.length} /><ShiftStat label="present" tone="text-success" value={group.present} /><ShiftStat label="absent" tone="text-danger" value={group.absent} /><ShiftStat label="leave" tone="text-amber-600 dark:text-amber-300" value={group.leave} /><span className="rounded-lg bg-card px-2 py-1 font-semibold text-muted ring-1 ring-border">{formatDurationMinutes(group.workingMinutes)} worked</span></div>
                    </div>
                    <div className="space-y-1.5 p-2.5">{group.days.map((day) => <RecordedDay day={day} detail={person.dayDetails[day]} key={day} />)}</div>
                  </section>
                )) : <div className="px-4 py-10 text-center"><CalendarDays aria-hidden className="mx-auto text-muted" size={20} /><p className="mt-2 text-sm font-medium text-text-primary">No recorded days</p><p className="mt-1 text-xs text-muted">Attendance has not been captured for this month.</p></div>}
              </div>
            </section>
          </div>        </div>
      </div>
    </div>
  );
}

function groupRecordedDays(days: string[], details: Record<string, MonthlyAttendanceDayDetail>) {
  const groups = new Map<string, { key: string; name: string; timeLabel: string; sortOrder: number; days: string[]; present: number; absent: number; leave: number; workingMinutes: number }>();
  for (const day of days) {
    const detail = details[day];
    if (!detail) continue;
    const key = detail.shiftId ?? "unassigned";
    const group = groups.get(key) ?? {
      key,
      name: detail.shiftName ?? "Shift not assigned",
      timeLabel: detail.shiftStartTime && detail.shiftEndTime ? `${detail.shiftStartTime}–${detail.shiftEndTime}` : "No roster shift",
      sortOrder: detail.shiftSortOrder ?? Number.MAX_SAFE_INTEGER,
      days: [],
      present: 0,
      absent: 0,
      leave: 0,
      workingMinutes: 0,
    };
    group.days.push(day);
    group.workingMinutes += detail.workingMinutes;
    if (detail.status === "PRESENT") group.present += 1;
    if (detail.status === "ABSENT") group.absent += 1;
    if (detail.status === "LEAVE") group.leave += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name));
}
function shiftPanelTone(name: string) { const value = name.toLowerCase(); if (value.includes("morning")) return { edge: "border-l-amber-500/70", header: "bg-linear-to-r from-amber-500/[0.10] to-elevated/30", badge: "bg-amber-500/10 text-amber-700 ring-amber-500/20 dark:text-amber-300" }; if (value.includes("evening")) return { edge: "border-l-sky-500/70", header: "bg-linear-to-r from-sky-500/[0.10] to-elevated/30", badge: "bg-sky-500/10 text-sky-700 ring-sky-500/20 dark:text-sky-300" }; if (value.includes("night")) return { edge: "border-l-violet-500/70", header: "bg-linear-to-r from-violet-500/[0.10] to-elevated/30", badge: "bg-violet-500/10 text-violet-700 ring-violet-500/20 dark:text-violet-300" }; return { edge: "border-l-muted/50", header: "bg-linear-to-r from-elevated/70 to-elevated/30", badge: "bg-elevated text-muted ring-border" }; }function shiftInitials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function ShiftStat({ label, tone, value }: { label: string; tone: string; value: number }) { return <span className="rounded-lg bg-card px-2 py-1 font-semibold text-muted ring-1 ring-border"><strong className={tone}>{value}</strong> {label}</span>; }function Metric({ icon: Icon, label, tone, value }: { icon: typeof CalendarDays; label: string; tone: string; value: number | string }) { return <div className="flex items-center gap-3 px-5 py-4 sm:px-6"><span className={`grid h-9 w-9 place-items-center rounded-xl bg-card shadow-sm ring-1 ring-border ${tone}`}><Icon aria-hidden size={16} /></span><div><p className="text-lg font-bold tracking-tight text-text-primary">{value}</p><p className="text-xs text-muted">{label}</p></div></div>; }
function DetailMetric({ icon: Icon, label, note, tone, value }: { icon: typeof CalendarDays; label: string; note?: string; tone: string; value: number | string }) { return <div className="rounded-xl border border-border bg-linear-to-br from-card to-elevated/20 p-3.5 shadow-sm"><div className="flex items-center gap-2"><span className={`grid h-8 w-8 place-items-center rounded-xl bg-elevated ring-1 ring-border ${tone}`}><Icon aria-hidden size={15} /></span><p className="text-xs font-medium text-muted">{label}</p></div><p className={`mt-2.5 text-lg font-bold tracking-tight ${tone}`}>{value}</p>{note ? <p className="mt-1 text-[10px] leading-4 text-muted">{note}</p> : null}</div>; }
function DistributionItem({ label, tone, value }: { label: string; tone: string; value: number }) { return <span className="inline-flex items-center gap-1.5 text-xs text-muted"><span className={`h-2 w-2 rounded-full ${tone}`} /><strong className="font-semibold text-text-primary">{value}</strong> {label}</span>; }
function Legend({ label, status }: { label: string; status: keyof typeof statusStyle }) { return <span className={`inline-flex items-center gap-1.5 ${statusStyle[status].split(" ")[1]}`}><span className={`h-2 w-2 rounded-full ${statusStyle[status].split(" ")[0]}`} />{label}</span>; }
function Count({ tone, value }: { tone: "success" | "danger" | "warning" | "late"; value: number }) { const toneClass = value ? tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : tone === "late" ? "text-fuchsia-600 dark:text-fuchsia-300" : "text-amber-600 dark:text-amber-300" : "text-muted"; return <td className={`border-b border-border px-3 py-3 text-center text-sm font-semibold ${toneClass}`}>{value || "—"}</td>; }
function SummaryDrawerHandle({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) { const label = expanded ? "Collapse summary" : "Expand summary"; return <button aria-label={label} className="group absolute top-1/2 right-0 z-50 grid h-16 w-6 translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl border border-accent/30 bg-card/95 text-accent shadow-md shadow-black/10 backdrop-blur transition duration-200 hover:border-accent/50 hover:bg-accent hover:text-white hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={(event) => { event.stopPropagation(); onToggle(); }} onKeyDown={(event) => event.stopPropagation()} title={label} type="button"><span className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-card px-2 py-1 text-[9px] font-semibold text-text-primary opacity-0 shadow-lg transition group-hover:opacity-100 ${expanded ? "right-full mr-2" : "left-full ml-2"}`}>{label}</span>{expanded ? <ChevronsLeft aria-hidden size={15} strokeWidth={2.25} /> : <ChevronsRight aria-hidden size={15} strokeWidth={2.25} />}</button>; }function RateCell({ value }: { value: number | null }) { return <td className="border-b border-border px-3 py-3 text-center"><span className={`text-sm font-semibold ${rateTone(value)}`}>{value === null ? "—" : `${value}%`}</span><span className="mx-auto mt-1.5 block h-1 w-10 overflow-hidden rounded-full bg-border"><span className={`block h-full rounded-full ${value === null ? "bg-muted/30" : value >= 95 ? "bg-success" : value >= 80 ? "bg-amber-500" : "bg-danger"}`} style={{ width: `${value ?? 0}%` }} /></span></td>; }
function DayHeader({ day }: { day: string }) { const value = new Date(`${day}T00:00:00Z`); const weekend = value.getUTCDay() === 0 || value.getUTCDay() === 6; return <th className={`min-w-9 border-b border-border px-1 py-2 text-center ${weekend ? "bg-accent/[0.045]" : ""}`}><span className={`block text-[9px] ${weekend ? "text-accent" : ""}`}>{value.toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" })}</span><span className="mt-0.5 block text-xs text-text-primary">{value.getUTCDate()}</span></th>; }
function StatusCell({ day, status }: { day: string; status: AttendanceStatus | undefined }) { const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()); return <td className={`border-b border-border px-1 py-2 text-center ${weekend ? "bg-accent/[0.025]" : ""}`}><span aria-label={`${formatFullDate(day)}: ${status ? statusLabel[status] : "No record"}`} className={`mx-auto grid h-7 w-7 place-items-center rounded-lg text-[10px] font-bold ring-1 transition-transform group-hover:scale-[1.03] ${status ? statusStyle[status] : "bg-elevated text-muted ring-border"}`} title={`${formatFullDate(day)} · ${status ? statusLabel[status] : "No record"}`}>{status === "PRESENT" ? "P" : status === "ABSENT" ? "A" : status === "LEAVE" ? "L" : "—"}</span></td>; }
function ExceptionLegend({ code, label, tone }: { code: string; label: string; tone: string }) { return <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-1 text-[9px] font-semibold text-muted ring-1 ring-border"><span className={`grid h-4 min-w-4 place-items-center rounded px-0.5 text-[7px] font-black text-white ${tone}`}>{code}</span>{label}</span>; }
function ExceptionBadge({ code, label, tone }: { code: string; label: string; tone: string }) { return <span aria-label={label} className={`grid h-4 min-w-4 place-items-center rounded px-0.5 text-[7px] font-black text-white ${tone}`} title={label}>{code}</span>; }
function CalendarDay({ day, detail }: { day: string; detail: MonthlyAttendanceDayDetail | undefined }) { const date = new Date(`${day}T00:00:00Z`); const weekend = [0, 6].includes(date.getUTCDay()); const status = detail?.status; return <div className={`min-h-[5.75rem] overflow-hidden rounded-xl border p-1.5 ${status ? statusStyle[status] : weekend ? "border-accent/10 bg-accent/[0.025] text-muted" : "border-border bg-elevated/45 text-muted"}`} title={`${formatFullDate(day)} · ${detail?.shiftName ?? "No shift"} · ${status ? statusLabel[status] : "No record"}`}><div className="flex items-start justify-between gap-1"><span className="text-[10px] font-bold">{date.getUTCDate()}</span><span className="text-[8px] font-black">{status === "PRESENT" ? "P" : status === "ABSENT" ? "A" : status === "LEAVE" ? "L" : "—"}</span></div><p className="mt-1 truncate text-[8px] font-semibold" title={detail?.shiftName ?? undefined}>{detail?.shiftName ?? "No shift"}</p><p className="mt-0.5 truncate text-[7px] opacity-75">{detail?.shiftStartTime && detail.shiftEndTime ? `${detail.shiftStartTime}–${detail.shiftEndTime}` : "—"}</p><div className="mt-2 flex flex-wrap gap-0.5">{detail?.lateMinutes ? <ExceptionBadge code="LT" label={`Late ${formatDurationMinutes(detail.lateMinutes)}`} tone="bg-fuchsia-500" /> : null}{detail?.leftEarlyMinutes ? <ExceptionBadge code="LE" label={`Left early ${formatDurationMinutes(detail.leftEarlyMinutes)}`} tone="bg-cyan-500" /> : null}{detail?.overtimeMinutes ? <ExceptionBadge code="OT" label={`Overtime ${formatDurationMinutes(detail.overtimeMinutes)}`} tone="bg-violet-500" /> : null}</div></div>; }
function RecordedDay({ day, detail }: { day: string; detail: MonthlyAttendanceDayDetail | undefined }) { if (!detail) return null; const date = new Date(`${day}T00:00:00Z`); return <article className="grid w-full min-w-0 grid-cols-[minmax(6.25rem,1.2fr)_repeat(5,minmax(0,0.55fr))_minmax(4.25rem,auto)] items-center gap-1.5 rounded-xl border border-border bg-elevated/20 px-3 py-2.5 transition-colors hover:border-accent/25 hover:bg-accent/[0.025]"><div className="flex min-w-0 items-center gap-2.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-card text-xs font-bold text-text-primary ring-1 ring-border">{date.getUTCDate()}</span><div className="min-w-0"><p className="truncate text-[10px] font-semibold text-text-primary">{date.toLocaleDateString("en-GB", { weekday: "short", month: "short", timeZone: "UTC" })}</p><p className="mt-0.5 truncate text-[8px] text-muted">{detail.shiftStartTime && detail.shiftEndTime ? `${detail.shiftStartTime}–${detail.shiftEndTime}` : "No shift time"}</p></div></div><DayFact label="Clock in" value={detail.clockInAt ?? "—"} /><DayFact label="Sign off" value={detail.signOffAt ?? "—"} /><DayFact label="Worked" value={detail.workingMinutes ? formatDurationMinutes(detail.workingMinutes) : "—"} /><DayFact label="Break" value={detail.breakMinutes ? formatDurationMinutes(detail.breakMinutes) : "—"} /><DayFact label="Overtime" value={detail.overtimeMinutes ? formatDurationMinutes(detail.overtimeMinutes) : "—"} /><div className="flex min-w-20 flex-col items-end gap-1"><span className={`shrink-0 rounded-full px-2 py-1 text-[8px] font-bold ring-1 ${statusStyle[detail.status]}`}>{statusLabel[detail.status]}</span>{detail.lateMinutes || detail.leftEarlyMinutes || detail.overtimeMinutes ? <span className="flex flex-wrap justify-end gap-0.5">{detail.lateMinutes ? <ExceptionBadge code="LT" label={`Late ${formatDurationMinutes(detail.lateMinutes)}`} tone="bg-fuchsia-500" /> : null}{detail.leftEarlyMinutes ? <ExceptionBadge code="LE" label={`Left early ${formatDurationMinutes(detail.leftEarlyMinutes)}`} tone="bg-cyan-500" /> : null}{detail.overtimeMinutes ? <ExceptionBadge code="OT" label={`Overtime ${formatDurationMinutes(detail.overtimeMinutes)}`} tone="bg-violet-500" /> : null}</span> : null}</div></article>; }function DayFact({ label, value }: { label: string; value: string }) { return <span className="min-w-0"><span className="block truncate text-[8px] text-muted">{label}</span><strong className="mt-0.5 block truncate text-[9px] font-semibold text-text-primary">{value}</strong></span>; }
function formatDateRange(from: string, to: string) { const formatter = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }); return `${formatter.format(new Date(`${from}T00:00:00Z`))} – ${formatter.format(new Date(`${to}T00:00:00Z`))}`; }
function formatFullDate(day: string) { return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)); }
function calendarOffset(day: string) { const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); return (weekday + 6) % 7; }
function rate(present: number, absent: number) { const workedDays = present + absent; return workedDays ? Math.round((present / workedDays) * 100) : null; }
function rateTone(value: number | null) { return value === null ? "text-muted" : value >= 95 ? "text-success" : value >= 80 ? "text-amber-600 dark:text-amber-300" : "text-danger"; }
function dhakaMonth() { return dhakaDate().slice(0, 7); }
function dhakaDate() { const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Dhaka" }).formatToParts(); const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value; return `${value("year")}-${value("month")}-${value("day")}`; }
function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function shiftMonth(value: string, offset: number) { const [year, month] = value.split("-").map(Number); const date = new Date(Date.UTC(year, month - 1 + offset, 1)); return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`; }
















