"use client";

import { GripVertical, Trash2 } from "lucide-react";
import Link from "next/link";
import {
  Children,
  Fragment,
  useActionState,
  useState,
  useTransition,
  type DragEvent,
  type ReactNode,
} from "react";

import {
  clockTimeInTimeZone,
  dateKey,
  eachDayOfWeek,
  parseDateKey,
} from "../../lib/hr/calendar";
import {
  formatMonthDay,
  formatShiftRange,
  formatWeekRange,
  formatWeekdayLabel,
} from "../../lib/hr/presenters";
import {
  formatOvertimeHours,
  overtimePersonShiftKey,
} from "../../lib/overtime/domain/hours";
import { isBaseShiftId } from "../../lib/roster/domain/base-shifts";
import { isShiftRunningAt } from "../../lib/roster/domain/shift-clock";
import { ROSTER_ERRORS } from "../../lib/roster/domain/errors";
import type {
  RosterBoard,
  RosterPerson,
  RosterSlotRecord,
  RosterWeekRecord,
} from "../../lib/roster/server/roster-service";
import { avatarColor, personInitials } from "../../lib/team/server/presenters";
import {
  assignRosterSlotAction,
  createNextWeekDraftAction,
  createShiftAction,
  publishRosterWeekAction,
  removeShiftAction,
  startCurrentWeekAction,
  unassignRosterSlotAction,
  type RosterActionState,
} from "../(protected)/roster/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";

const emptyState: RosterActionState = {};

type DragPayload = {
  userId: string;
  workDate?: string;
};

export function RosterBoard({
  board,
  canEdit,
  view,
}: {
  board: RosterBoard;
  canEdit: boolean;
  view: "current" | "next";
}) {
  const selected = view === "next" ? board.nextWeek : board.week;
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const leaveKeys = new Set(board.approvedLeaveKeys);
  const holidayDates = new Set(board.companyHolidayDates);
  const overtimeByKey = new Map(
    board.approvedOvertime.map((row) => [
      overtimePersonShiftKey(row.userId, row.workDate, row.shiftId),
      row.extraMinutes,
    ]),
  );

  function dropOnShift(shiftId: string, workDate: string) {
    if (!canEdit || !selected) {
      return;
    }
    return async (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const raw =
        event.dataTransfer.getData("text/plain") ||
        event.dataTransfer.getData("application/json");
      if (!raw) {
        return;
      }
      const payload = JSON.parse(raw) as DragPayload;
      const formData = new FormData();
      formData.set("weekId", selected.id);
      formData.set("userId", payload.userId);
      formData.set("shiftId", shiftId);
      formData.set("workDate", workDate);
      if (holidayDates.has(workDate)) {
        setError(ROSTER_ERRORS.COMPANY_HOLIDAY);
        return;
      }
      if (leaveKeys.has(`${payload.userId}:${workDate}`)) {
        const confirmed = window.confirm(ROSTER_ERRORS.LEAVE_CONFLICT);
        if (!confirmed) {
          return;
        }
        formData.set("acknowledgeLeaveConflict", "1");
      }
      startTransition(async () => {
        const result = await assignRosterSlotAction(formData);
        setError(result.error ?? "");
      });
    };
  }

  function dropToPeople() {
    if (!canEdit || !selected) {
      return;
    }
    return async (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const raw =
        event.dataTransfer.getData("text/plain") ||
        event.dataTransfer.getData("application/json");
      if (!raw) {
        return;
      }
      const payload = JSON.parse(raw) as DragPayload;
      if (!payload.workDate) {
        return;
      }
      const formData = new FormData();
      formData.set("weekId", selected.id);
      formData.set("userId", payload.userId);
      formData.set("workDate", payload.workDate);
      startTransition(async () => {
        const result = await unassignRosterSlotAction(formData);
        setError(result.error ?? "");
      });
    };
  }

  function removeExtraShift(shiftId: string, shiftName: string) {
    if (!canEdit) {
      return;
    }
    const confirmed = window.confirm(
      `Remove ${shiftName}? Anyone assigned to this shift will be unassigned.`,
    );
    if (!confirmed) {
      return;
    }
    const formData = new FormData();
    formData.set("shiftId", shiftId);
    startTransition(async () => {
      const result = await removeShiftAction(formData);
      setError(result.error ?? "");
    });
  }

  return (
    <section>
      <PageHeader
        actions={canEdit ? <AdminRosterActions selected={selected} view={view} /> : null}
        kicker="Roster"
        subtitle="Published week for Asia/Dhaka. Admins drag people onto shifts. Executives see the published snapshot."
        title="Current Roster"
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-elevated/50 p-0.5">
          <ViewLink active={view === "current"} href="/roster/current">
            This week
          </ViewLink>
          <ViewLink active={view === "next"} href="/roster/current?view=next">
            Next week
          </ViewLink>
        </div>
        {pending ? (
          <p className="text-[12px] font-medium text-accent">Saving roster…</p>
        ) : null}
      </div>

      <FormError message={error} />

      {selected ? (
        <PublishedBoard
          canEdit={canEdit}
          days={eachDayOfWeek(parseDateKey(selected.weekStart)).map(dateKey)}
          holidayDates={holidayDates}
          leaveKeys={leaveKeys}
          onDropShift={dropOnShift}
          onDropToPeople={dropToPeople()}
          onRemoveShift={canEdit ? removeExtraShift : undefined}
          overtimeByKey={overtimeByKey}
          people={board.people}
          pending={pending}
          showNowBadge={view === "current"}
          shifts={board.shifts}
          today={board.today}
          week={selected}
        />
      ) : (
        <EmptyRoster canEdit={canEdit} view={view} />
      )}

      {canEdit ? <AddShiftTypeForm /> : null}
    </section>
  );
}

function AdminRosterActions({
  selected,
  view,
}: {
  selected: RosterWeekRecord | null;
  view: "current" | "next";
}) {
  const [startState, startAction] = useActionState(
    startCurrentWeekAction,
    emptyState,
  );
  const [publishState, publishAction] = useActionState(
    publishRosterWeekAction,
    emptyState,
  );

  return (
    <div className="flex flex-wrap gap-2">
      {!selected && view === "current" ? (
        <form action={startAction}>
          <PendingButton pendingLabel="Starting…">Start this week</PendingButton>
          <FormError message={startState.error} />
        </form>
      ) : null}
      <form action={createNextWeekDraftAction}>
        <PendingButton
          className="ui-btn px-3 py-2 font-semibold"
          pendingLabel="Opening…"
        >
          New shift
        </PendingButton>
      </form>
      {selected?.status === "DRAFT" ? (
        <form action={publishAction}>
          <input name="weekId" type="hidden" value={selected.id} />
          <PendingButton pendingLabel="Publishing…">Publish</PendingButton>
          <FormError message={publishState.error} />
        </form>
      ) : null}
    </div>
  );
}

function EmptyRoster({
  canEdit,
  view,
}: {
  canEdit: boolean;
  view: "current" | "next";
}) {
  return (
    <div className="ui-panel-dashed">
      <div>
        <h2 className="text-lg font-semibold">
          {view === "next" ? "No next-week roster yet" : "No published roster this week"}
        </h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-muted">
          {canEdit
            ? view === "next"
              ? "Use New shift to clone this week into a draft, then publish."
              : "Start this week to open a live board, then drag people onto Morning, Evening, or Night."
            : "Nothing is published for this week yet."}
        </p>
      </div>
    </div>
  );
}

function PublishedBoard({
  canEdit,
  days,
  holidayDates,
  leaveKeys,
  onDropShift,
  onDropToPeople,
  onRemoveShift,
  overtimeByKey,
  people,
  pending,
  shifts,
  showNowBadge,
  today,
  week,
}: {
  canEdit: boolean;
  days: string[];
  holidayDates: Set<string>;
  leaveKeys: Set<string>;
  onDropShift: (
    shiftId: string,
    workDate: string,
  ) => ((event: DragEvent<HTMLElement>) => void) | undefined;
  onDropToPeople?: (event: DragEvent<HTMLElement>) => void;
  onRemoveShift?: (shiftId: string, shiftName: string) => void;
  overtimeByKey: Map<string, number>;
  people: RosterPerson[];
  pending: boolean;
  shifts: RosterBoard["shifts"];
  showNowBadge: boolean;
  today: string;
  week: RosterWeekRecord;
}) {
  const slotsByDayShift = new Map<string, RosterSlotRecord[]>();
  for (const slot of week.slots) {
    const key = `${slot.workDate}:${slot.shiftId}`;
    const current = slotsByDayShift.get(key) ?? [];
    current.push(slot);
    slotsByDayShift.set(key, current);
  }
  const [peopleOver, setPeopleOver] = useState(false);
  const clock = showNowBadge ? clockTimeInTimeZone(new Date()) : null;

  return (
    <div className={`space-y-4 ${pending ? "pointer-events-none opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <p className="font-medium tracking-tight">
          {formatWeekRange(week.weekStart, week.weekEnd)}
        </p>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
            week.status === "DRAFT"
              ? "border-warning/30 bg-warning/10 text-warning"
              : "border-success/30 bg-success/10 text-success"
          }`}
        >
          {week.status === "DRAFT" ? "Draft" : "Published"}
        </span>
      </div>
      <div className="flex items-start gap-4">
        <div className={`ui-panel min-w-0 overflow-auto ${canEdit ? "flex-1" : "w-full"}`}>
          <div
            className="grid min-w-[44rem] gap-2 p-3"
            style={{
              gridTemplateColumns: `6.25rem repeat(${shifts.length}, minmax(9rem, 1fr))`,
            }}
          >
            <div className="sticky left-0 z-10 bg-card" />
            {shifts.map((shift, index) => {
              const removable = Boolean(onRemoveShift) && !isBaseShiftId(shift.id);
              const tone = SHIFT_HEADER[index % SHIFT_HEADER.length];
              const isNow =
                clock !== null &&
                isShiftRunningAt(shift.startTime, shift.endTime, clock);
              return (
                <div
                  className={`rounded-lg border px-2 ${
                    isNow
                      ? `py-2 ${tone.now}`
                      : `border-transparent py-1.5 ${tone.idle}`
                  }`}
                  key={shift.id}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <p
                        className={`text-[13px] leading-none font-semibold tracking-tight ${
                          isNow ? tone.title : "text-text-primary"
                        }`}
                      >
                        {shift.name}
                      </p>
                      <p className="mt-1 text-[11px] leading-none text-muted">
                        {formatShiftRange(shift.startTime, shift.endTime)}
                      </p>
                      {isNow ? (
                        <span
                          className={`mt-1.5 inline-block rounded-full px-1.5 py-px text-[9px] font-semibold tracking-wide uppercase ${tone.badge}`}
                        >
                          Now
                        </span>
                      ) : null}
                    </div>
                    {removable ? (
                      <button
                        aria-label={`Remove ${shift.name} shift type`}
                        className="shrink-0 rounded-md p-1 text-muted transition hover:bg-danger/10 hover:text-danger"
                        onClick={() => onRemoveShift?.(shift.id, shift.name)}
                        type="button"
                      >
                        <Trash2 aria-hidden size={13} strokeWidth={1.75} />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {days.map((day) => {
              const isToday = day === today;
              const isHoliday = holidayDates.has(day);
              return (
                <Fragment key={day}>
                  <div className="sticky left-0 z-10 self-start bg-card pr-2">
                    <div
                      className={`rounded-lg border px-2 py-2 ${
                        isToday
                          ? "border-accent/40 bg-accent/10"
                          : isHoliday
                            ? "border-cyan/25 bg-cyan/8"
                            : "border-border/80 bg-elevated/40"
                      }`}
                    >
                      <p
                        className={`text-[13px] leading-none font-semibold tracking-tight ${
                          isToday ? "text-accent" : "text-text-primary"
                        }`}
                      >
                        {formatWeekdayLabel(day)}
                      </p>
                      <p className="mt-1 text-[11px] leading-none text-muted">
                        {formatMonthDay(day)}
                      </p>
                      {isToday || isHoliday ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {isToday ? (
                            <span className="rounded-full bg-accent/20 px-1.5 py-px text-[9px] font-semibold tracking-wide text-accent uppercase">
                              Today
                            </span>
                          ) : null}
                          {isHoliday ? (
                            <span className="rounded-full bg-cyan/20 px-1.5 py-px text-[9px] font-semibold tracking-wide text-cyan uppercase">
                              Holiday
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {shifts.map((shift) => {
                    const slots = slotsByDayShift.get(`${day}:${shift.id}`) ?? [];
                    return (
                      <DropZone
                        closed={isHoliday}
                        disabled={!canEdit || isHoliday}
                        emptyHint={canEdit && !isHoliday ? "Drop here" : isHoliday ? "Closed" : ""}
                        key={shift.id}
                        label={`${formatWeekdayLabel(day)} ${shift.name}`}
                        onDrop={isHoliday ? undefined : onDropShift(shift.id, day)}
                      >
                        {slots.map((slot) => (
                          <PersonChip
                            canDrag={canEdit}
                            key={slot.id}
                            leaveHint={leaveKeys.has(`${slot.userId}:${day}`)}
                            overtimeMinutes={overtimeByKey.get(
                              overtimePersonShiftKey(
                                slot.userId,
                                day,
                                shift.id,
                              ),
                            )}
                            person={slot.user}
                            workDate={day}
                          />
                        ))}
                      </DropZone>
                    );
                  })}
                </Fragment>
              );
            })}
          </div>
        </div>
        {canEdit ? (
          <aside className="ui-panel sticky top-20 flex w-64 shrink-0 flex-col p-3">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold tracking-tight">People</h2>
              <p className="text-[11px] text-muted">
                {people.length} executive{people.length === 1 ? "" : "s"}
              </p>
            </div>
            <div
              className={`mb-2 rounded-lg border border-dashed px-2 py-2 text-center text-[11px] ${
                peopleOver
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border text-muted"
              }`}
            >
              Drop here to unassign
            </div>
            <div
              aria-label="People. Drop here to remove from a shift."
              className="flex max-h-[min(70vh,40rem)] min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto"
              onDragLeave={() => setPeopleOver(false)}
              onDragOver={(event) => {
                event.preventDefault();
                setPeopleOver(true);
              }}
              onDrop={(event) => {
                setPeopleOver(false);
                onDropToPeople?.(event);
              }}
            >
              {people.length === 0 ? (
                <p className="text-sm text-muted">No executives to roster.</p>
              ) : (
                people.map((person) => (
                  <PersonChip
                    canDrag
                    key={person.id}
                    leaveHint={false}
                    person={person}
                  />
                ))
              )}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

const SHIFT_HEADER = [
  {
    idle: "bg-accent/8",
    now: "border-accent/40 bg-accent/10",
    title: "text-accent",
    badge: "bg-accent/20 text-accent",
  },
  {
    idle: "bg-cyan/8",
    now: "border-cyan/40 bg-cyan/10",
    title: "text-cyan",
    badge: "bg-cyan/20 text-cyan",
  },
  {
    idle: "bg-warning/8",
    now: "border-warning/40 bg-warning/10",
    title: "text-warning",
    badge: "bg-warning/20 text-warning",
  },
] as const;

function PersonChip({
  canDrag,
  leaveHint,
  overtimeMinutes,
  person,
  workDate,
}: {
  canDrag: boolean;
  leaveHint: boolean;
  overtimeMinutes?: number;
  person: RosterPerson;
  workDate?: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-1.5 py-1 text-[12px] ${
        leaveHint
          ? "border-warning/40 bg-warning/10"
          : overtimeMinutes
            ? "border-warning/35 bg-warning/8"
            : "border-border bg-surface"
      } ${canDrag ? "cursor-grab active:cursor-grabbing" : ""}`}
      draggable={canDrag}
      onDragStart={(event) => {
        event.dataTransfer.setData(
          "text/plain",
          JSON.stringify({ userId: person.id, workDate } satisfies DragPayload),
        );
        event.dataTransfer.effectAllowed = "move";
      }}
    >
      {canDrag ? (
        <GripVertical
          aria-hidden
          className="shrink-0 text-muted/70"
          size={12}
          strokeWidth={1.75}
        />
      ) : null}
      <span
        aria-hidden
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[9px] font-semibold text-white"
        style={{ background: avatarColor(person.name) }}
      >
        {personInitials(person.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium leading-4">{person.name}</p>
        <p className="truncate text-[11px] leading-4 text-muted">{person.employeeId}</p>
        {leaveHint ? (
          <p className="mt-0.5 text-[10px] font-semibold tracking-wide text-warning uppercase">
            On leave
          </p>
        ) : null}
        {overtimeMinutes ? (
          <p className="mt-0.5 text-[10px] font-semibold tracking-wide text-warning uppercase">
            OT {formatOvertimeHours(overtimeMinutes)}h
          </p>
        ) : null}
      </div>
    </div>
  );
}

function DropZone({
  children,
  closed = false,
  disabled,
  emptyHint,
  label,
  onDrop,
}: {
  children?: ReactNode;
  closed?: boolean;
  disabled: boolean;
  emptyHint?: string;
  label: string;
  onDrop?: (event: DragEvent<HTMLElement>) => void;
}) {
  const [over, setOver] = useState(false);
  const empty = Children.count(children) === 0;

  return (
    <div
      aria-label={label}
      className={`rounded-xl border border-dashed p-1.5 transition ${
        closed
          ? "min-h-16 border-cyan/20 bg-cyan/5"
          : over
            ? "min-h-16 border-accent bg-accent/10"
            : empty
              ? "min-h-16 border-border bg-background/30"
              : "border-border bg-background/50"
      }`}
      onDragLeave={() => setOver(false)}
      onDragOver={(event) => {
        if (!disabled) {
          event.preventDefault();
          setOver(true);
        }
      }}
      onDrop={(event) => {
        setOver(false);
        onDrop?.(event);
      }}
    >
      <p className="sr-only">{label}</p>
      {empty ? (
        <p className="grid h-12 place-items-center text-[11px] text-muted/50">
          {emptyHint || "—"}
        </p>
      ) : (
        <div className="space-y-1.5">{children}</div>
      )}
    </div>
  );
}

function ViewLink({
  active,
  children,
  href,
}: {
  active: boolean;
  children: string;
  href: string;
}) {
  return (
    <Link
      className={`rounded-md px-3 py-1.5 text-[13px] transition ${
        active
          ? "bg-accent font-medium text-white"
          : "text-muted hover:bg-[var(--hover-fill)] hover:text-text-primary"
      }`}
      href={href}
    >
      {children}
    </Link>
  );
}

function AddShiftTypeForm() {
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState(
    async (previous: RosterActionState, formData: FormData) => {
      const result = await createShiftAction(previous, formData);
      if (result.ok) {
        setFormKey((current) => current + 1);
      }
      return result;
    },
    emptyState,
  );

  return (
    <form action={action} className="ui-panel mt-6 p-4">
      <h2 className="text-[13px] font-semibold tracking-tight">Add shift type</h2>
      <p className="mt-0.5 text-[11px] text-muted">
        Adds a new column on the board. Extra types can be removed from the
        column header. Overnight windows such as 23:00–07:00 are allowed.
      </p>
      <ShiftTypeFields key={formKey} pending={pending} />
      {state.ok && !pending ? (
        <p className="mt-2 text-[11px] font-medium text-success" role="status">
          Shift type added. It is now a column on the board.
        </p>
      ) : null}
      {state.error ? <FormError message={state.error} /> : null}
    </form>
  );
}

function ShiftTypeFields({ pending }: { pending: boolean }) {
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const overnight = startTime !== "" && endTime !== "" && startTime > endTime;
  const sameTime = startTime !== "" && endTime !== "" && startTime === endTime;
  const fieldClass =
    "ui-field h-10 w-full px-3 text-sm disabled:cursor-wait disabled:opacity-55";

  return (
    <>
      <div className="mt-3 grid items-end gap-2 sm:grid-cols-[minmax(12rem,1fr)_8rem_8rem_auto]">
        <div>
          <label
            className="mb-1 block text-[11px] font-medium text-muted"
            htmlFor="shift-type-name"
          >
            Name
          </label>
          <input
            autoComplete="off"
            className={fieldClass}
            disabled={pending}
            id="shift-type-name"
            maxLength={40}
            name="name"
            placeholder="Split"
            required
          />
        </div>
        <div>
          <label
            className="mb-1 block text-[11px] font-medium text-muted"
            htmlFor="shift-type-start"
          >
            Start
          </label>
          <input
            className={`${fieldClass} tabular-nums`}
            disabled={pending}
            id="shift-type-start"
            name="startTime"
            onChange={(event) => setStartTime(event.target.value)}
            required
            step={60}
            type="time"
            value={startTime}
          />
        </div>
        <div>
          <label
            className="mb-1 block text-[11px] font-medium text-muted"
            htmlFor="shift-type-end"
          >
            End
          </label>
          <input
            className={`${fieldClass} tabular-nums`}
            disabled={pending}
            id="shift-type-end"
            name="endTime"
            onChange={(event) => setEndTime(event.target.value)}
            required
            step={60}
            type="time"
            value={endTime}
          />
        </div>
        <PendingButton
          className="ui-btn ui-btn-primary h-10 px-3"
          disabled={sameTime}
          pendingLabel="Adding…"
        >
          Add shift type
        </PendingButton>
      </div>
      {overnight ? (
        <p className="mt-2 text-[11px] font-medium text-cyan">
          Overnight shift — ends the next calendar day.
        </p>
      ) : null}
      {sameTime ? (
        <p className="mt-2 text-[11px] text-danger">
          Start and end must be different times.
        </p>
      ) : null}
    </>
  );
}
