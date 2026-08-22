"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";

import {
  setAvailabilityAction,
  type AvailabilityActionState,
} from "../(protected)/availability/actions";
import type { AvailabilityStatus } from "../../lib/availability/domain/status";
import { AVAILABILITY_LABELS } from "../../lib/availability/domain/status";
import { PRESENCE_TONE } from "../../lib/presence/domain/indicator";
import { usePresenceRefresh } from "./presence-provider";
import { PendingButton } from "./pending-button";

const OPTIONS: AvailabilityStatus[] = ["ONLINE", "BUSY", "ON_BREAK"];
const initialState: AvailabilityActionState = {};

export function AvailabilityPicker({
  status,
}: {
  status: AvailabilityStatus;
}) {
  const router = useRouter();
  const refreshPresence = usePresenceRefresh();
  const [state, action] = useActionState(
    async (previous: AvailabilityActionState, formData: FormData) => {
      const result = await setAvailabilityAction(previous, formData);
      if (!result.error) {
        await refreshPresence();
        router.refresh();
      }
      return result;
    },
    initialState,
  );

  return (
    <form action={action} className="space-y-1">
      {OPTIONS.map((option) => (
        <PendingButton
          aria-current={option === status ? "true" : undefined}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] ${
            option === status
              ? "bg-accent/15 font-medium text-accent"
              : "text-text-primary hover:bg-hover-fill"
          }`}
          disabled={option === status}
          key={option}
          name="status"
          pendingLabel="Updating…"
          role="menuitemradio"
          value={option}
        >
          <span
            aria-hidden
            className={`h-2 w-2 shrink-0 rounded-full ${PRESENCE_TONE[option]} ${
              option === "ONLINE" ? "presence-pulse" : ""
            }`}
          />
          {AVAILABILITY_LABELS[option]}
        </PendingButton>
      ))}
      <p aria-live="polite" className="min-h-4 px-1 text-xs text-danger">
        {state.error ?? ""}
      </p>
    </form>
  );
}
