"use client";

import { Modal as RosterModal } from "./modal";

import { CalendarDays, FileSpreadsheet, GripVertical, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Children,
  Fragment,
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
  type DragEvent,
  type ReactNode,
} from "react";

import {
  dateKey,
  eachDayOfWeek,
  isWeeklyHolidayDate,
  isWeeklyHolidayWeekday,
  parseDateKey,
} from "../../lib/hr/calendar";
import {
  formatMonthDay,
  formatShiftRange,
  formatWeekNumber,
  formatWeekRange,
  formatWeekdayLabel,
} from "../../lib/hr/presenters";
import {
  formatOvertimeHours,
  overtimePersonShiftKey,
} from "../../lib/overtime/domain/hours";
import { isBaseShiftId, shiftColumnTone } from "../../lib/roster/domain/base-shifts";
import { ROSTER_ERRORS } from "../../lib/roster/domain/errors";
import type { RosterCsvUnmatchedReason } from "../../lib/roster/domain/roster-csv";
import { liveShiftWindows } from "../../lib/roster/domain/shift-clock";
import type {
  RosterBoard,
  RosterCsvImportReport,
  RosterPerson,
  RosterSlotRecord,
  RosterWeekRecord,
} from "../../lib/roster/server/roster-service";
import { PresenceAvatar } from "./presence-mark";
import { UserAvatar } from "./user-avatar";
import {
  assignRosterSlotAction,
  createNextWeekDraftAction,
  createShiftAction,
  importNextWeekRosterAction,
  publishRosterWeekAction,
  removeShiftAction,
  setWeeklyHolidayEnabledAction,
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

function parseDragPayload(raw: string): DragPayload | null {
  if (!raw) {
    return null;
  }
  try {
    const value = JSON.parse(raw) as Partial<DragPayload>;
    return typeof value.userId === "string"
      ? {
          userId: value.userId,
          workDate:
            typeof value.workDate === "string" ? value.workDate : undefined,
        }
      : null;
  } catch {
    return null;
  }
}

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
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const leaveKeys = new Set(board.approvedLeaveKeys);
  const holidayDates = new Set(board.companyHolidayDates);
  const workingWeeklyDates = new Set(board.weeklyHolidayWorkingDates);
  const overtimeByKey = new Map(
    board.approvedOvertime.map((row) => [
      overtimePersonShiftKey(row.userId, row.workDate, row.shiftId),
      row.extraMinutes,
    ]),
  );

  function assignToShift(userId: string, shiftId: string, workDate: string, previousWorkDate?: string) {
      if (!canEdit || !selected || pending) return;
      setNotice("");
      const formData = new FormData();
      formData.set("weekId", selected.id);
      formData.set("userId", userId);
      formData.set("shiftId", shiftId);
      formData.set("workDate", workDate);
      if (isWeeklyHolidayDate(parseDateKey(workDate), workingWeeklyDates)) {
        setError(ROSTER_ERRORS.WEEKLY_HOLIDAY);
        return;
      }
      if (holidayDates.has(workDate)) {
        setError(ROSTER_ERRORS.COMPANY_HOLIDAY);
        return;
      }
      if (leaveKeys.has(`${userId}:${workDate}`)) {
        const confirmed = window.confirm(ROSTER_ERRORS.LEAVE_CONFLICT);
        if (!confirmed) {
          return;
        }
        formData.set("acknowledgeLeaveConflict", "1");
      }
      startTransition(async () => {
        const result = await assignRosterSlotAction(formData);
        if (!result.error && previousWorkDate && previousWorkDate !== workDate) {
          const source = new FormData();
          source.set("weekId", selected.id);
          source.set("userId", userId);
          source.set("workDate", previousWorkDate);
          const moved = await unassignRosterSlotAction(source);
          setError(moved.error ?? "");
          return;
        }
        setError(result.error ?? "");
        if (!result.error) setNotice("Shift assigned.");
      });
  }

  function dropOnShift(shiftId: string, workDate: string) {
    if (!canEdit || !selected) return;
    return (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const payload = parseDragPayload(event.dataTransfer.getData("text/plain") || event.dataTransfer.getData("application/json"));
      if (payload) assignToShift(payload.userId, shiftId, workDate, payload.workDate);
    };
  }

  function removeAssignment(userId: string, workDate: string) {
    if (!canEdit || !selected || pending) return;
    const formData = new FormData();
    formData.set("weekId", selected.id);
    formData.set("userId", userId);
    formData.set("workDate", workDate);
    setNotice("");
    startTransition(async () => {
      const result = await unassignRosterSlotAction(formData);
      setError(result.error ?? "");
      if (!result.error) setNotice("Assignment removed.");
    });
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
      const payload = parseDragPayload(raw);
      if (!payload?.workDate) {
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
      `Remove ${shiftName}? Assignments from today onward will be unassigned. Past roster history is kept.`,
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

  function toggleWeeklyHoliday(day: string, enabled: boolean) {
    if (!canEdit || pending) {
      return;
    }
    const formData = new FormData();
    formData.set("date", day);
    formData.set("enabled", enabled ? "1" : "0");
    startTransition(async () => {
      const result = await setWeeklyHolidayEnabledAction(formData);
      setError(result.error ?? "");
    });
  }

  return (
    <section>
      <PageHeader
        kicker="Roster"
        subtitle={
          view === "next"
            ? "Plan next week’s shifts, review standing-plan changes, then publish."
            : "Live Asia/Dhaka board. Presence appears on the shift running now."
        }
        title={view === "next" ? "Next Week" : "Current Roster"}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border/80 bg-background/70 p-1 shadow-sm">
          <ViewLink active={view === "current"} href="/roster/current">
            This week
          </ViewLink>
          <ViewLink active={view === "next"} href="/roster/current?view=next">
            Next week
          </ViewLink>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && view === "next" ? <ImportCsvButton /> : null}
          {pending ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 text-[12px] font-medium text-accent">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              Saving…
            </span>
          ) : null}
          {canEdit ? (
            <AdminRosterActions selected={selected} view={view} />
          ) : null}
        </div>
      </div>

      <FormError message={error ?? undefined} />
      <p className="text-xs text-muted" role="status">{notice}</p>
      {canEdit && selected ? (
        <form aria-label="Assign roster shift" className="ui-panel mb-4 grid items-end gap-3 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); assignToShift(String(data.get("userId")), String(data.get("shiftId")), String(data.get("workDate"))); }}>
          <label className="grid min-w-0 gap-1 text-xs font-medium">Executive
            <select aria-label="Executive" className="ui-field min-h-10 w-full px-2" name="userId" required disabled={pending} defaultValue=""><option value="" disabled>Select executive…</option>{board.people.map(person => <option key={person.id} value={person.id}>{person.name} · {person.employeeId}</option>)}</select>
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-medium">Work date
            <input className="ui-field min-h-10 w-full px-2" type="date" name="workDate" min={selected.weekStart > board.today ? selected.weekStart : board.today} max={selected.weekEnd} required disabled={pending} />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-medium">Shift
            <select aria-label="Shift" className="ui-field min-h-10 w-full px-2" name="shiftId" required disabled={pending}>{board.shifts.map(shift => <option key={shift.id} value={shift.id}>{shift.name}</option>)}</select>
          </label>
          <PendingButton pending={pending} pendingLabel="Assigning…" className="ui-btn ui-btn-primary min-h-10">Assign shift</PendingButton>
        </form>
      ) : null}

      {selected ? (
        <PublishedBoard
          canEdit={canEdit}
          days={eachDayOfWeek(parseDateKey(selected.weekStart)).map(dateKey)}
          holidayDates={holidayDates}
          leaveKeys={leaveKeys}
          onDropShift={dropOnShift}
          onDropToPeople={dropToPeople()}
          onRemoveShift={canEdit ? removeExtraShift : undefined}
          onRemoveAssignment={canEdit ? removeAssignment : undefined}
          overtimeByKey={overtimeByKey}
          people={board.people}
          pending={pending}
          showNowBadge={view === "current"}
          shifts={board.shifts}
          today={board.today}
          view={view}
          weekRelation={view === "next" ? board.nextWeekRelation : null}
          onToggleWeeklyHoliday={canEdit ? toggleWeeklyHoliday : undefined}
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
  const [resetState, resetAction] = useActionState(
    createNextWeekDraftAction,
    emptyState,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!selected && view === "current" ? (
        <form action={startAction}>
          <PendingButton pendingLabel="Starting…">Start this week</PendingButton>
          <FormError message={startState.error} />
        </form>
      ) : null}
      {view === "next" && selected?.status !== "PUBLISHED" ? (
        <form
          action={resetAction}
          onSubmit={(event) => {
            if (
              !window.confirm(
                "Reset next week? This replaces the draft with a copy of this week.",
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <PendingButton
            className="ui-btn px-3 py-2 font-semibold"
            pendingLabel="Resetting…"
          >
            Reset
          </PendingButton>
          <FormError message={resetState.error} />
        </form>
      ) : null}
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

function ImportCsvButton() {
  const [open, setOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);

  return (
    <>
      <button
        className="inline-flex items-center gap-2 rounded-lg border border-accent/35 bg-accent/10 px-3.5 py-2 text-sm font-semibold text-accent shadow-sm transition hover:border-accent/55 hover:bg-accent/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent/50"
        onClick={() => {
          setModalKey((current) => current + 1);
          setOpen(true);
        }}
        type="button"
      >
        <FileSpreadsheet aria-hidden size={16} strokeWidth={2.25} />
        Import roster
      </button>
      {open ? (
        <ImportCsvModal key={modalKey} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function ImportCsvModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    file: File;
    fileName: string;
    rows: string[][];
  } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [report, setReport] = useState<RosterCsvImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function resetFileInput() {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function loadPreview(file: File | null) {
    if (!file) {
      setPreview(null);
      setPreviewError(null);
      return;
    }
    setReading(true);
    setPreviewError(null);
    setError(null);
    try {
      const { readRosterSpreadsheetRowsFromBytes } = await import("../../lib/roster/domain/roster-spreadsheet");
      const rows = readRosterSpreadsheetRowsFromBytes({
        name: file.name,
        bytes: await file.arrayBuffer(),
      });
      if (rows.length === 0) {
        throw new Error("That file has no rows to preview.");
      }
      setPreview({ file, fileName: file.name, rows });
    } catch (loadError) {
      setPreview(null);
      setPreviewError(
        loadError instanceof Error
          ? loadError.message
          : "Could not read that roster file.",
      );
    } finally {
      setReading(false);
    }
  }

  function clearPreview() {
    setPreview(null);
    setPreviewError(null);
    setError(null);
    resetFileInput();
  }

  function handleConfirm() {
    if (!preview) {
      return;
    }
    const formData = new FormData();
    formData.set("csv", preview.file);
    startTransition(async () => {
      const result = await importNextWeekRosterAction(emptyState, formData);
      if (result.report) {
        setReport(result.report);
        router.refresh();
        return;
      }
      setError(result.error ?? "The import could not be completed.");
    });
  }

  const subtitle = preview
    ? `Review ${preview.fileName}, then confirm to fill next week.`
    : "Download the template, fill ID / Name / Mon–Sun, then upload Excel or CSV to preview.";

  return (
    <RosterModal
      icon={<FileSpreadsheet aria-hidden size={20} strokeWidth={2.25} />}
      onClose={onClose}
      panelClassName={preview ? "max-w-4xl" : "max-w-lg"}
      subtitle={subtitle}
      title="Import roster"
    >
      {report ? (
        <div className="space-y-5">
          <ImportCsvReport report={report} />
          <div className="flex justify-end border-t border-border/60 pt-4">
            <button
              className="ui-btn ui-btn-primary px-4 py-2 font-semibold"
              onClick={onClose}
              type="button"
            >
              Close
            </button>
          </div>
        </div>
      ) : preview ? (
        <div className="space-y-5">
          <ImportSheetPreview fileName={preview.fileName} rows={preview.rows} />
          <FormError message={error ?? undefined} />
          <div className="flex flex-wrap justify-end gap-2 border-t border-border/60 pt-4">
            <button
              className="ui-btn px-3 py-2"
              disabled={pending || reading}
              onClick={clearPreview}
              type="button"
            >
              Choose another file
            </button>
            <button
              className="ui-btn px-3 py-2"
              disabled={pending || reading}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="ui-btn ui-btn-primary px-4 py-2 font-semibold disabled:cursor-wait disabled:opacity-55"
              disabled={pending || reading}
              onClick={handleConfirm}
              type="button"
            >
              {pending ? "Importing…" : "Confirm import"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-surface-2/35 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
                <FileSpreadsheet aria-hidden size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">Weekly roster template</p>
                <p className="text-xs text-muted">Excel or CSV · ID, Name, Mon–Sun</p>
              </div>
            </div>
            <a
              className="ui-btn shrink-0 px-3 py-1.5 text-sm font-semibold"
              download
              href="/templates/roster-import-template.xlsx"
            >
              Download
            </a>
          </div>

          <div>
            <label
              className={`group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
                reading
                  ? "cursor-wait border-border/60 bg-surface-2/20 opacity-70"
                  : "border-border/80 bg-surface-2/25 hover:border-accent/45 hover:bg-accent/5"
              }`}
              htmlFor="next-week-roster-file"
            >
              <Upload
                aria-hidden
                className={reading ? "text-muted" : "text-muted group-hover:text-accent"}
                size={28}
                strokeWidth={1.75}
              />
              <span className="text-sm font-medium">
                {reading ? "Reading sheet…" : "Choose Excel or CSV file"}
              </span>
              <span className="text-xs text-muted">.xlsx, .xls, or .csv</span>
            </label>
            <input
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="sr-only"
              disabled={reading}
              id="next-week-roster-file"
              onChange={(event) => {
                void loadPreview(event.target.files?.[0] ?? null);
              }}
              ref={fileInputRef}
              type="file"
            />
          </div>

          <FormError message={previewError ?? undefined} />
          <div className="flex justify-end border-t border-border/60 pt-4">
            <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
              Cancel
            </button>
          </div>
        </div>
      )}
    </RosterModal>
  );
}

const PREVIEW_ROW_LIMIT = 200;

function ImportSheetPreview({
  fileName,
  rows,
}: {
  fileName: string;
  rows: string[][];
}) {
  const visibleRows = rows.slice(0, PREVIEW_ROW_LIMIT);
  const columnCount = visibleRows.reduce(
    (max, row) => Math.max(max, row.length),
    0,
  );
  const truncated = rows.length > PREVIEW_ROW_LIMIT;
  const headerRowIndex = findPreviewHeaderRowIndex(visibleRows);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{fileName}</p>
          <p className="text-xs text-muted">
            {rows.length} row{rows.length === 1 ? "" : "s"}
            {truncated ? ` · first ${PREVIEW_ROW_LIMIT} shown` : ""}
          </p>
        </div>
        <span className="rounded-full border border-border/70 bg-surface-2/50 px-2.5 py-0.5 text-[11px] font-medium text-muted">
          Preview
        </span>
      </div>
      <div className="max-h-[min(24rem,60vh)] overflow-auto rounded-xl border border-border/70 bg-background/40 shadow-inner">
        <table className="min-w-full border-collapse text-left text-xs">
          <tbody>
            {visibleRows.map((row, rowIndex) => {
              const isHeader = rowIndex === headerRowIndex;
              return (
                <tr
                  className={
                    isHeader
                      ? "sticky top-0 z-10 border-b border-accent/25 bg-accent/10 font-semibold text-accent"
                      : "border-b border-border/40 last:border-b-0 even:bg-surface-2/15"
                  }
                  key={`${rowIndex}-${row[0] ?? "row"}`}
                >
                  {Array.from({ length: columnCount }, (_, columnIndex) => (
                    <td
                      className="max-w-[9rem] truncate whitespace-nowrap px-2.5 py-2 align-top"
                      key={columnIndex}
                      title={row[columnIndex] ?? ""}
                    >
                      {(row[columnIndex] ?? "").trim() === ""
                        ? "\u00a0"
                        : row[columnIndex]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {visibleRows.length === 0 ? (
        <p className="text-sm text-muted">No rows to preview.</p>
      ) : null}
    </div>
  );
}

function findPreviewHeaderRowIndex(rows: string[][]): number {
  for (const [index, row] of rows.entries()) {
    const cells = row.map((cell) => cell.trim().toLowerCase());
    const hasId = cells.some((cell) => /^id(\s*no\.?)?$/.test(cell));
    const hasName = cells.some((cell) => cell === "name");
    const weekdayCount = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].filter(
      (weekday) => cells.includes(weekday),
    ).length;
    if (hasId && hasName && weekdayCount >= 5) {
      return index;
    }
  }
  return -1;
}

const UNMATCHED_REASON_LABEL: Record<RosterCsvUnmatchedReason, string> = {
  unknown_person: "No matching CS executive",
  unknown_shift: "Shift column not in roster",
  admin_not_rosterable: "Admins are not assigned to shifts",
  duplicate: "Already placed for that day or column",
};

function ImportCsvReport({ report }: { report: RosterCsvImportReport }) {
  return (
    <div role="status">
      <p className="text-sm text-muted">
        Placed {report.placedCount} executive
        {report.placedCount === 1 ? "" : "s"} on next week. Review the board,
        then Publish.
      </p>
      {report.leavePlacements.length > 0 ? (
        <div className="mt-3">
          <p className="text-[11px] font-semibold tracking-wide text-warning uppercase">
            On leave
          </p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {report.leavePlacements.map((row) => (
              <li key={row.employeeId}>
                {row.name} · {row.dates.map(formatMonthDay).join(", ")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {report.unmatched.length > 0 ? (
        <div className="mt-3">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            Unmatched
          </p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {report.unmatched.map((row, index) => (
              <li key={`${row.shiftLabel}-${row.employeeId ?? row.name}-${index}`}>
                {row.name}
                {row.employeeId ? ` · ${row.employeeId}` : ""} ·{" "}
                {UNMATCHED_REASON_LABEL[row.reason]}
              </li>
            ))}
          </ul>
        </div>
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
    <div className="ui-panel overflow-hidden">
      <div className="border-b border-border bg-elevated/35 px-6 py-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border bg-background/60 text-muted">
          <CalendarDays aria-hidden size={22} strokeWidth={1.5} />
        </div>
        <h2 className="mt-4 text-lg font-semibold tracking-tight">
          {view === "next" ? "No next-week roster yet" : "No published roster this week"}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
          {canEdit
            ? view === "next"
              ? "Import a CSV or use Reset to clone this week into a draft, then publish."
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
  onRemoveAssignment,
  onToggleWeeklyHoliday,
  overtimeByKey,
  people,
  pending,
  shifts,
  showNowBadge,
  today,
  view,
  week,
  weekRelation,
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
  onRemoveAssignment?: (userId: string, workDate: string) => void;
  onToggleWeeklyHoliday?: (day: string, enabled: boolean) => void;
  overtimeByKey: Map<string, number>;
  people: RosterPerson[];
  pending: boolean;
  shifts: RosterBoard["shifts"];
  showNowBadge: boolean;
  today: string;
  view: "current" | "next";
  week: RosterWeekRecord;
  weekRelation: RosterBoard["nextWeekRelation"];
}) {
  const slotsByDayShift = new Map<string, RosterSlotRecord[]>();
  const assignmentCountByUser = new Map<string, number>();
  for (const slot of week.slots) {
    const key = `${slot.workDate}:${slot.shiftId}`;
    const current = slotsByDayShift.get(key) ?? [];
    current.push(slot);
    slotsByDayShift.set(key, current);
    assignmentCountByUser.set(
      slot.userId,
      (assignmentCountByUser.get(slot.userId) ?? 0) + 1,
    );
  }
  const [peopleOver, setPeopleOver] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!showNowBadge) {
      return;
    }
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [showNowBadge]);
  const liveWorkDateByShift = new Map<string, string>();
  if (showNowBadge) {
    for (const window of liveShiftWindows(shifts, now).current) {
      const liveDateKey = dateKey(window.workDate);
      if (liveDateKey >= week.weekStart && liveDateKey <= week.weekEnd) {
        liveWorkDateByShift.set(window.shiftId, liveDateKey);
      }
    }
  }

  return (
    <div className="ui-panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-elevated/35 px-4 py-3">
        <p className="text-[13px] tracking-tight">
          <span className="font-semibold">{formatWeekNumber(week)}</span>
          <span className="text-muted">
            {" "}
            · {formatWeekRange(week.weekStart, week.weekEnd)}
          </span>
        </p>
        <StatusPill
          label={week.status === "DRAFT" ? "Draft" : "Published"}
          tone={week.status === "DRAFT" ? "warning" : "success"}
        />
        {weekRelation === "same_as_current" ? (
          <StatusPill label="Same as current week" tone="cyan" />
        ) : null}
        {weekRelation === "modified" ? (
          <StatusPill label="Modified" tone="warning" />
        ) : null}
        {canEdit ? (
          <span className="ml-auto text-[11px] text-muted">
            {week.slots.length} assignment{week.slots.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <div
        className={`flex flex-col items-start gap-4 p-3 sm:p-4 xl:flex-row ${pending ? "pointer-events-none opacity-60" : ""}`}
      >
        <div className="w-full min-w-0 flex-1 overflow-auto overscroll-contain rounded-xl border border-border/70 bg-background/20" role="region" aria-label="Weekly roster calendar" tabIndex={0}>
          <div
            className="grid min-w-[45rem] gap-2 p-2 sm:p-3"
            style={{
              gridTemplateColumns: `6rem repeat(${shifts.length}, minmax(9.5rem, 1fr))`,
            }}
          >
            <div className="sticky left-0 top-0 z-20 bg-card" />
            {shifts.map((shift) => {
              const removable = Boolean(onRemoveShift) && !isBaseShiftId(shift.id);
              const tone = SHIFT_TONES[shiftColumnTone(shift.id)];
              const isNow = liveWorkDateByShift.has(shift.id);
              return (
                <div
                  aria-current={isNow ? "true" : undefined}
                  className={`sticky top-0 z-10 rounded-xl border px-2.5 py-2.5 shadow-sm ${
                    isNow ? tone.now : `border-border/50 ${tone.idle}`
                  }`}
                  key={shift.id}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div className="flex min-h-[13px] flex-wrap items-center gap-1.5">
                        <p
                          className={`text-[13px] leading-none font-semibold tracking-tight ${
                            isNow ? tone.title : "text-text-primary"
                          }`}
                        >
                          {shift.name}
                        </p>
                        {isNow ? (
                          <span
                            className={`rounded-full px-1.5 py-px text-[9px] font-semibold tracking-wide uppercase ${tone.badge}`}
                          >
                            Now
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] leading-none text-muted">
                        {formatShiftRange(shift.startTime, shift.endTime)}
                      </p>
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
            {days.map((day, dayIndex) => {
              const isToday = day === today;
              const isHoliday = holidayDates.has(day);
              const isSunday = isWeeklyHolidayWeekday(parseDateKey(day));
              const weeklyHolidayOn = isSunday && isHoliday;
              const striped = dayIndex % 2 === 1;
              return (
                <Fragment key={day}>
                  <div className="sticky left-0 z-10 self-start bg-card pr-1">
                    <div
                      className={`rounded-xl border px-2 py-2 shadow-sm ${
                        isToday
                          ? "border-accent/40 bg-accent/10"
                          : isHoliday
                            ? "border-danger/30 bg-danger/10"
                            : "border-border/70 bg-elevated/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <p
                            className={`text-[13px] leading-none font-semibold tracking-tight ${
                              isToday
                                ? "text-accent"
                                : isHoliday
                                  ? "text-danger"
                                  : "text-text-primary"
                            }`}
                          >
                            {formatWeekdayLabel(day)}
                          </p>
                          <p className="mt-1 text-[11px] leading-none text-muted">
                            {formatMonthDay(day)}
                          </p>
                        </div>
                        {isSunday && onToggleWeeklyHoliday ? (
                          <button
                            aria-checked={weeklyHolidayOn}
                            aria-label={
                              weeklyHolidayOn
                                ? "Disable Sunday weekly holiday"
                                : "Enable Sunday weekly holiday"
                            }
                            className={`mt-px flex h-4 w-7 shrink-0 items-center rounded-full px-0.5 transition ${
                              weeklyHolidayOn ? "bg-danger/70" : "bg-elevated"
                            } ${pending ? "opacity-60" : "hover:brightness-110"}`}
                            disabled={pending}
                            onClick={() =>
                              onToggleWeeklyHoliday(day, !weeklyHolidayOn)
                            }
                            role="switch"
                            type="button"
                          >
                            <span
                              className={`h-3 w-3 rounded-full bg-white shadow-sm transition ${
                                weeklyHolidayOn ? "translate-x-3" : ""
                              }`}
                            />
                          </button>
                        ) : null}
                      </div>
                      {isToday || isHoliday ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {isToday ? (
                            <span className="rounded-full bg-accent/20 px-1.5 py-px text-[9px] font-semibold tracking-wide text-accent uppercase">
                              Today
                            </span>
                          ) : null}
                          {isHoliday ? (
                            <span className="rounded-full bg-danger/20 px-1.5 py-px text-[9px] font-semibold tracking-wide text-danger uppercase">
                              Holiday
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {shifts.map((shift) => {
                    const slots = slotsByDayShift.get(`${day}:${shift.id}`) ?? [];
                    const live =
                      !isHoliday &&
                      liveWorkDateByShift.get(shift.id) === day;
                    return (
                      <DropZone
                        closed={isHoliday}
                        disabled={!canEdit || isHoliday}
                        emptyHint={
                          canEdit && !isHoliday
                            ? "Drop here"
                            : isHoliday
                              ? "Closed"
                              : ""
                        }
                        key={shift.id}
                        label={`${formatWeekdayLabel(day)} ${shift.name}${live ? ", current shift" : ""}`}
                        liveClass={
                          live
                            ? SHIFT_TONES[shiftColumnTone(shift.id)].cell
                            : undefined
                        }
                        onDrop={isHoliday ? undefined : onDropShift(shift.id, day)}
                        striped={striped}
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
                            showPresence={view === "current"}
                            workDate={day}
                            onRemove={canEdit && day >= today ? () => onRemoveAssignment?.(slot.userId, day) : undefined}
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
          <aside className="flex w-full shrink-0 self-start flex-col overflow-hidden rounded-xl border border-border bg-elevated/40 shadow-sm xl:w-[17.5rem]">
            <div className="border-b border-border px-4 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold tracking-tight">People</h2>
                <p className="text-[11px] text-muted">
                  {people.length} executive{people.length === 1 ? "" : "s"}
                </p>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-muted">
                Use Assign shift above, or drag to the grid. Remove a shift with its remove button or drop the person here.
              </p>
            </div>
            <div
              className={`mx-3 mt-3 rounded-lg border border-dashed px-2.5 py-2 text-center text-[11px] transition ${
                peopleOver
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border/80 bg-background/30 text-muted"
              }`}
            >
              Drop here to unassign
            </div>
            <div
              aria-label="People. Drop here to remove from a shift."
              className="flex max-h-[min(70vh,40rem)] min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-3 pt-2"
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
                <p className="px-1 py-6 text-center text-sm text-muted">
                  No executives to roster.
                </p>
              ) : (
                people.map((person) => (
                  <PersonChip
                    assignmentCount={assignmentCountByUser.get(person.id) ?? 0}
                    canDrag
                    key={person.id}
                    leaveHint={false}
                    person={person}
                    showPresence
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

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "success" | "warning" | "cyan";
}) {
  const styles = {
    success: "border-success/30 bg-success/10 text-success",
    warning: "border-warning/30 bg-warning/10 text-warning",
    cyan: "border-cyan/30 bg-cyan/10 text-cyan",
  } as const;
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

const SHIFT_TONES = {
  morning: {
    idle: "bg-accent/8",
    now: "border-accent/40 bg-accent/10",
    cell: "border-accent/40 bg-accent/8",
    title: "text-accent",
    badge: "bg-accent/20 text-accent",
  },
  evening: {
    idle: "bg-cyan/8",
    now: "border-cyan/40 bg-cyan/10",
    cell: "border-cyan/40 bg-cyan/8",
    title: "text-cyan",
    badge: "bg-cyan/20 text-cyan",
  },
  night: {
    idle: "bg-warning/8",
    now: "border-warning/40 bg-warning/10",
    cell: "border-warning/40 bg-warning/8",
    title: "text-warning",
    badge: "bg-warning/20 text-warning",
  },
  extra: {
    idle: "bg-success/8",
    now: "border-success/40 bg-success/10",
    cell: "border-success/40 bg-success/8",
    title: "text-success",
    badge: "bg-success/20 text-success",
  },
} as const;

function PersonChip({
  assignmentCount,
  canDrag,
  leaveHint,
  overtimeMinutes,
  onRemove,
  person,
  showPresence = false,
  workDate,
}: {
  assignmentCount?: number;
  canDrag: boolean;
  leaveHint: boolean;
  overtimeMinutes?: number;
  onRemove?: () => void;
  person: RosterPerson;
  showPresence?: boolean;
  workDate?: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[12px] shadow-sm transition ${
        leaveHint
          ? "border-warning/40 bg-warning/10"
          : overtimeMinutes
            ? "border-warning/35 bg-warning/8"
            : "border-border/80 bg-surface/90 hover:border-border"
      } ${canDrag ? "cursor-grab active:cursor-grabbing active:scale-[0.99]" : ""}`}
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
      {showPresence ? (
        <PresenceAvatar pipSize="xs" userId={person.id}>
          <UserAvatar className="h-6 w-6 rounded-full text-[9px]" name={person.name} size={24} userId={person.id} />
        </PresenceAvatar>
      ) : (
        <UserAvatar className="h-6 w-6 rounded-full text-[9px]" name={person.name} size={24} userId={person.id} />
      )}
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
      {assignmentCount !== undefined ? (
        <span
          aria-label={`${assignmentCount} assignment${assignmentCount === 1 ? "" : "s"}`}
          className="shrink-0 tabular-nums text-[12px] font-semibold text-muted"
        >
          {assignmentCount}
        </span>
      ) : null}
      {onRemove ? <button aria-label={`Remove ${person.name} from ${workDate}`} className="grid min-h-8 min-w-8 shrink-0 place-items-center rounded-md text-muted hover:bg-hover-fill hover:text-danger" onClick={onRemove} type="button"><X aria-hidden size={14} /></button> : null}
    </div>
  );
}

function DropZone({
  children,
  closed = false,
  disabled,
  emptyHint,
  label,
  liveClass,
  onDrop,
  striped = false,
}: {
  children?: ReactNode;
  closed?: boolean;
  disabled: boolean;
  emptyHint?: string;
  label: string;
  liveClass?: string;
  onDrop?: (event: DragEvent<HTMLElement>) => void;
  striped?: boolean;
}) {
  const [over, setOver] = useState(false);
  const empty = Children.count(children) === 0;
  const stripe = striped && !closed && !liveClass ? "bg-background/25" : "";

  return (
    <div
      aria-current={liveClass ? "true" : undefined}
      aria-label={label}
      className={`relative min-h-[4.25rem] rounded-xl border p-1.5 transition duration-150 ${stripe} ${
        closed
          ? "border-dashed border-danger/30 bg-danger/8"
          : over
            ? "border-dashed border-accent bg-accent/12 shadow-inner"
            : liveClass
              ? `border-solid shadow-sm ${liveClass}`
              : empty
                ? "border-dashed border-border/70 bg-background/20"
                : "border-border/60 bg-background/35"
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
        <p
          className={`grid h-full min-h-[3rem] place-items-center text-[11px] ${
            closed ? "text-danger/55" : "text-muted/45"
          }`}
        >
          {emptyHint || "—"}
        </p>
      ) : (
        <div className="flex flex-col gap-1">{children}</div>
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
      className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium transition ${
        active
          ? "bg-[var(--action-fill)] text-white shadow-sm"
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
    <form action={action} className="ui-panel mt-6 overflow-hidden">
      <div className="border-b border-border bg-elevated/30 px-4 py-3">
        <h2 className="text-[13px] font-semibold tracking-tight">Add shift type</h2>
        <p className="mt-0.5 text-[11px] text-muted">
          Adds a new column on the board. Extra types can be removed from the
          column header. Overnight windows such as 23:00–07:00 are allowed.
        </p>
      </div>
      <div className="p-4">
        <ShiftTypeFields key={formKey} pending={pending} />
        {state.ok && !pending ? (
          <p className="mt-2 text-[11px] font-medium text-success" role="status">
            Shift type added. It is now a column on the board.
          </p>
        ) : null}
        {state.error ? <FormError message={state.error} /> : null}
      </div>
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
