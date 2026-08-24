"use client";

import { Plus, X } from "lucide-react";
import { useActionState, useEffect, useState, type ReactNode } from "react";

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
        className="ui-btn group border border-accent/35 bg-accent px-3.5 py-2 text-white shadow-sm shadow-accent/20 transition-[background-color,border-color,box-shadow,transform] hover:border-accent/60 hover:bg-accent/85 hover:shadow-md hover:shadow-accent/20 active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Plus className="transition-transform group-hover:rotate-90" size={16} />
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
        aria-labelledby="holiday-modal-title"
        aria-modal="true"
        className="ui-panel w-full max-w-md p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="holiday-modal-title">
              {title}
            </h2>
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1 text-muted hover:bg-white/5"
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
