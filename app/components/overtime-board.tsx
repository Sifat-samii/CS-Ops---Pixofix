"use client";

import { Check, Timer, X } from "lucide-react";
import {
  useActionState,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";

import { formatCalendarDay, formatShiftRange } from "../../lib/hr/presenters";
import type { OvertimeSource, OvertimeStatus } from "../../lib/overtime/domain/errors";
import { formatOvertimeHours } from "../../lib/overtime/domain/hours";
import type {
  OvertimeAssignmentOption,
  OvertimeBoard as OvertimeBoardData,
} from "../../lib/overtime/server/overtime-service";
import {
  assignOvertimeAction,
  reviewOvertimeAction,
  type OvertimeActionState,
} from "../(protected)/roster/overtime/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";
import { PersonName } from "./presence-mark";

const emptyState: OvertimeActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

const SOURCE_LABEL: Record<OvertimeSource, string> = {
  ASSIGNED: "Assigned",
  AUTO: "Auto",
};

const STATUS_LABEL: Record<OvertimeStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

const STATUS_PILL: Record<OvertimeStatus, string> = {
  PENDING: "border-warning/30 bg-warning/10 text-warning",
  APPROVED: "border-success/30 bg-success/10 text-success",
  REJECTED: "border-danger/30 bg-danger/10 text-danger",
};

export function OvertimeBoard({ board }: { board: OvertimeBoardData }) {
  return (
    <section>
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <AssignOvertimeButton
              assignments={board.assignments}
              people={board.people}
            />
            <ReviewOvertimeButton pendingAuto={board.pendingAuto} />
          </div>
        }
        kicker="Roster"
        subtitle="Admin assigns overtime. Auto extra hours show on the roster immediately and wait here for review."
        title="Overtime"
      />

      {board.entries.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No overtime recorded yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              Assign overtime to an executive, or review auto overtime. Pending
              auto hours already show on the roster until they are rejected.
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Hours</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Note</th>
              </tr>
            </thead>
            <tbody>
              {board.entries.map((row) => (
                <tr className="border-t border-border" key={row.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      <PersonName name={row.user.name} userId={row.user.id} />
                    </p>
                    <p className="text-[11px] text-muted">{row.user.employeeId}</p>
                  </td>
                  <td className="px-4 py-3">{formatCalendarDay(row.workDate)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {row.extraMinutes > 0
                      ? formatOvertimeHours(row.extraMinutes)
                      : "Running"}
                  </td>
                  <td className="px-4 py-3">{SOURCE_LABEL[row.source]}</td>
                  <td className="px-4 py-3">
                    <span className={`ui-pill border ${STATUS_PILL[row.status]}`}>
                      {STATUS_LABEL[row.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{row.note ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function assignmentKey(row: OvertimeAssignmentOption): string {
  return `${row.workDate}|${row.shiftId}`;
}

function AssignOvertimeButton({
  assignments,
  people,
}: {
  assignments: OvertimeBoardData["assignments"];
  people: OvertimeBoardData["people"];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="ui-btn ui-btn-primary px-3 py-2"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Timer size={16} />
        Assign overtime
      </button>
      {open ? (
        <AssignOvertimeModal
          assignments={assignments}
          onClose={() => setOpen(false)}
          people={people}
        />
      ) : null}
    </>
  );
}

function AssignOvertimeModal({
  assignments,
  onClose,
  people,
}: {
  assignments: OvertimeBoardData["assignments"];
  onClose: () => void;
  people: OvertimeBoardData["people"];
}) {
  const [userId, setUserId] = useState("");
  const [slotKey, setSlotKey] = useState("");
  const [state, action] = useActionState(
    async (previous: OvertimeActionState, formData: FormData) => {
      const result = await assignOvertimeAction(previous, formData);
      if (!result.error) {
        onClose();
      }
      return result;
    },
    emptyState,
  );
  const personSlots = assignments.filter((row) => row.userId === userId);
  const selectedSlot = personSlots.find((row) => assignmentKey(row) === slotKey);

  return (
    <Modal
      onClose={onClose}
      subtitle="Select the executive, then a shift they are assigned this week."
      title="Assign overtime"
    >
      {people.length === 0 ? (
        <p className="text-sm text-muted">No executives to assign overtime.</p>
      ) : (
        <form action={action} className="space-y-4">
          <AssignOvertimeFields
            hasAnyAssignments={assignments.length > 0}
            onSlotKeyChange={setSlotKey}
            onUserIdChange={(next) => {
              setUserId(next);
              setSlotKey("");
            }}
            people={people}
            personSlots={personSlots}
            selectedSlot={selectedSlot}
            slotKey={slotKey}
            userId={userId}
          />
          <div className="flex justify-end gap-2">
            <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
              Cancel
            </button>
            {selectedSlot ? (
              <PendingButton pendingLabel="Saving…">Assign overtime</PendingButton>
            ) : null}
          </div>
          <FormError message={state.error} />
        </form>
      )}
    </Modal>
  );
}

function AssignOvertimeFields({
  hasAnyAssignments,
  onSlotKeyChange,
  onUserIdChange,
  people,
  personSlots,
  selectedSlot,
  slotKey,
  userId,
}: {
  hasAnyAssignments: boolean;
  onSlotKeyChange: (value: string) => void;
  onUserIdChange: (value: string) => void;
  people: OvertimeBoardData["people"];
  personSlots: OvertimeAssignmentOption[];
  selectedSlot: OvertimeAssignmentOption | undefined;
  slotKey: string;
  userId: string;
}) {
  const { pending } = useFormStatus();

  return (
    <>
      <div>
        <label className="mb-1.5 block text-[12px] font-medium" htmlFor="ot-user">
          Executive
        </label>
        <select
          className={fieldClass}
          disabled={pending}
          id="ot-user"
          name="userId"
          onChange={(event) => onUserIdChange(event.target.value)}
          required
          value={userId}
        >
          <option value="">Select executive</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name} · {person.employeeId}
            </option>
          ))}
        </select>
      </div>
      {userId ? (
        personSlots.length === 0 ? (
          <p className="text-sm leading-6 text-muted">
            {hasAnyAssignments
              ? "This executive is not assigned to a shift this week."
              : "This week's roster has no assignments yet. Start the week and assign this executive to a shift first."}
          </p>
        ) : (
          <fieldset className="space-y-2" disabled={pending}>
            <legend className="mb-1.5 text-[12px] font-medium">
              Shift this week
            </legend>
            {personSlots.map((row) => {
              const key = assignmentKey(row);
              return (
                <label
                  className="flex cursor-pointer items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm has-[:checked]:border-accent"
                  key={key}
                >
                  <input
                    checked={slotKey === key}
                    className="mt-1"
                    name="slotKey"
                    onChange={() => onSlotKeyChange(key)}
                    required
                    type="radio"
                    value={key}
                  />
                  <span>
                    <span className="block font-medium">
                      {formatCalendarDay(row.workDate)} · {row.shiftName}
                    </span>
                    <span className="text-[12px] text-muted">
                      {formatShiftRange(row.startTime, row.endTime)}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        )
      ) : null}
      {selectedSlot ? (
        <>
          <input name="workDate" type="hidden" value={selectedSlot.workDate} />
          <input name="shiftId" type="hidden" value={selectedSlot.shiftId} />
          <div>
            <label
              className="mb-1.5 block text-[12px] font-medium"
              htmlFor="ot-hours"
            >
              Extra hours
            </label>
            <input
              className={`${fieldClass} tabular-nums`}
              defaultValue={0.5}
              disabled={pending}
              id="ot-hours"
              max={12}
              min={0.5}
              name="extraHours"
              required
              step={0.5}
              type="number"
            />
          </div>
          <div>
            <label
              className="mb-1.5 block text-[12px] font-medium"
              htmlFor="ot-note"
            >
              Note
            </label>
            <input
              className={fieldClass}
              disabled={pending}
              id="ot-note"
              maxLength={200}
              name="note"
              placeholder="Optional"
              type="text"
            />
          </div>
        </>
      ) : null}
    </>
  );
}

function ReviewOvertimeButton({
  pendingAuto,
}: {
  pendingAuto: OvertimeBoardData["pendingAuto"];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="ui-btn px-3 py-2" onClick={() => setOpen(true)} type="button">
        Review overtime
      </button>
      {open ? (
        <ReviewOvertimeModal
          onClose={() => setOpen(false)}
          pendingAuto={pendingAuto}
        />
      ) : null}
    </>
  );
}

function ReviewOvertimeModal({
  onClose,
  pendingAuto,
}: {
  onClose: () => void;
  pendingAuto: OvertimeBoardData["pendingAuto"];
}) {
  return (
    <Modal
      onClose={onClose}
      subtitle="Approve or reject extra hours detected after clock-in. Rejected hours leave the roster."
      title="Review overtime"
    >
      {pendingAuto.length === 0 ? (
        <p className="text-sm leading-6 text-muted">
          No auto overtime to review. Extra hours will appear here once clock-in
          exists.
        </p>
      ) : (
        <ul className="space-y-3">
          {pendingAuto.map((row) => (
            <li className="rounded-lg border border-border p-3" key={row.id}>
              <p className="text-[13px] font-medium">
                <PersonName name={row.user.name} userId={row.user.id} /> ·{" "}
                {row.user.employeeId}
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                {formatCalendarDay(row.workDate)} ·{" "}
                {row.extraMinutes > 0
                  ? formatOvertimeHours(row.extraMinutes)
                  : "Running"}{" "}
                hours
              </p>
              <ReviewActions entryId={row.id} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function ReviewActions({ entryId }: { entryId: string }) {
  const [state, action] = useActionState(reviewOvertimeAction, emptyState);
  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-2">
      <input name="entryId" type="hidden" value={entryId} />
      <ReviewButton decision="APPROVED" />
      <ReviewButton decision="REJECTED" />
      <FormError message={state.error} />
    </form>
  );
}

function ReviewButton({ decision }: { decision: "APPROVED" | "REJECTED" }) {
  const { pending } = useFormStatus();
  const approve = decision === "APPROVED";
  return (
    <button
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-55 ${
        approve ? "bg-success hover:bg-success/80" : "bg-danger hover:bg-danger/80"
      }`}
      disabled={pending}
      name="decision"
      type="submit"
      value={decision}
    >
      {approve ? <Check aria-hidden size={14} /> : <X aria-hidden size={14} />}
      {approve ? "Approve" : "Reject"}
    </button>
  );
}

function Modal({
  children,
  onClose,
  subtitle,
  title,
}: {
  children: ReactNode;
  onClose: () => void;
  subtitle: string;
  title: string;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        aria-labelledby="overtime-modal-title"
        aria-modal="true"
        className="ui-panel w-full max-w-md p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="overtime-modal-title">
              {title}
            </h2>
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1 text-muted hover:bg-[var(--hover-fill)]"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
