"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";

import {
  deleteCompanyHolidayAction,
  type LeaveActionState,
} from "../(protected)/leave/actions";

export function RemoveCompanyHolidayButton({
  date,
  name,
}: {
  date: string;
  name: string;
}) {
  const [state, action] = useActionState(deleteCompanyHolidayAction, {} as LeaveActionState);

  useEffect(() => {
    if (state.error) {
      window.alert(state.error);
    }
  }, [state.error]);

  return (
    <form
      action={action}
      className="inline-flex"
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Remove ${name}? That date will become a working day again.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input name="date" type="hidden" value={date} />
      <RemoveSubmitButton name={name} />
    </form>
  );
}

function RemoveSubmitButton({ name }: { name: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      aria-busy={pending}
      aria-label={`Remove ${name}`}
      className="rounded p-0.5 text-muted hover:bg-danger/10 hover:text-danger disabled:cursor-wait disabled:opacity-55"
      disabled={pending}
      title={pending ? "Removing…" : `Remove ${name}`}
      type="submit"
    >
      <Trash2 aria-hidden size={11} strokeWidth={1.75} />
    </button>
  );
}
