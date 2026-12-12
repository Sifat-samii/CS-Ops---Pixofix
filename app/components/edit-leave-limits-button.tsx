"use client";

import { Modal } from "./modal";

import { Pencil } from "lucide-react";
import { useActionState, useState } from "react";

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