"use client";

import { Modal } from "./modal";

import { Plus } from "lucide-react";
import { useActionState, useState } from "react";

import {
  createCompanyHolidayAction,
  type LeaveActionState,
} from "../(protected)/leave/actions";
import { FormError } from "./form-error";
import { PendingButton } from "./pending-button";

const emptyState: LeaveActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

export function CreateHolidayButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="ui-btn ui-btn-primary group border border-accent/35 px-3.5 py-2 shadow-sm shadow-accent/20 transition-[background-color,border-color,box-shadow,transform] hover:border-accent/60 hover:shadow-md hover:shadow-accent/20 active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Plus aria-hidden size={16} />
        <span>Create holiday</span>
      </button>
      {open ? <CreateHolidayModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CreateHolidayModal({ onClose }: { onClose: () => void }) {
  const [state, action] = useActionState(
    async (previous: LeaveActionState, formData: FormData) => {
      const result = await createCompanyHolidayAction(previous, formData);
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
      subtitle="Office closed day for the company calendar"
      title="Create holiday"
    >
      <form action={action} className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="holiday-date">
            Date
          </label>
          <input
            className={fieldClass}
            id="holiday-date"
            name="date"
            required
            type="date"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="holiday-name">
            Name
          </label>
          <input
            className={fieldClass}
            id="holiday-name"
            maxLength={80}
            name="name"
            required
            type="text"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            className="ui-btn px-3 py-2"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <PendingButton pendingLabel="Creating…">Create holiday</PendingButton>
        </div>
        <FormError message={state.error} />
      </form>
    </Modal>
  );
}
