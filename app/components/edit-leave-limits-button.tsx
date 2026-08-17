"use client";

import { Pencil, X } from "lucide-react";
import { useActionState, useEffect, useState, type ReactNode } from "react";

import {
  updateLeaveLimitsAction,
  type LeaveActionState,
} from "../(protected)/leave/actions";
import { LEAVE_TYPE_LABELS } from "../../lib/hr/presenters";
import { LEAVE_BALANCE_TYPES, type LeaveBalanceType } from "../../lib/leave/domain/display";
import { FormError } from "./form-error";
import { PendingButton } from "./pending-button";

const emptyState: LeaveActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm tabular-nums disabled:cursor-wait disabled:opacity-55";

export function EditLeaveLimitsButton({
  employeeId,
  limits,
  name,
  userId,
}: {
  employeeId: string;
  limits: Record<LeaveBalanceType, number>;
  name: string;
  userId: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        aria-label={`Edit leave limits for ${name}`}
        className="ui-btn h-8 px-2.5 text-[12px]"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Pencil aria-hidden size={13} strokeWidth={1.75} />
        Edit
      </button>
      {open ? (
        <EditLeaveLimitsModal
          employeeId={employeeId}
          limits={limits}
          name={name}
          onClose={() => setOpen(false)}
          userId={userId}
        />
      ) : null}
    </>
  );
}

function EditLeaveLimitsModal({
  employeeId,
  limits,
  name,
  onClose,
  userId,
}: {
  employeeId: string;
  limits: Record<LeaveBalanceType, number>;
  name: string;
  onClose: () => void;
  userId: string;
}) {
  const [state, action] = useActionState(
    async (previous: LeaveActionState, formData: FormData) => {
      const result = await updateLeaveLimitsAction(previous, formData);
      if (!result.error) {
        onClose();
      }
      return result;
    },
    emptyState,
  );

  return (
    <Modal
      onClose={onClose}
      subtitle={`${name} · ${employeeId}. Default is 5 days for each type.`}
      title="Edit leave limits"
    >
      <form action={action} className="space-y-4">
        <input name="userId" type="hidden" value={userId} />
        <div className="grid gap-3">
          {LEAVE_BALANCE_TYPES.map((type) => (
            <div key={type}>
              <label className="mb-1.5 block text-[12px] font-medium" htmlFor={`limit-${type}`}>
                {LEAVE_TYPE_LABELS[type]}
              </label>
              <input
                className={fieldClass}
                defaultValue={limits[type]}
                id={`limit-${type}`}
                max={366}
                min={0}
                name={type}
                required
                step={1}
                type="number"
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
            Cancel
          </button>
          <PendingButton pendingLabel="Saving…">Save limits</PendingButton>
        </div>
        <FormError message={state.error} />
      </form>
    </Modal>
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
        aria-labelledby="leave-limits-title"
        aria-modal="true"
        className="ui-panel w-full max-w-md p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="leave-limits-title">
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
