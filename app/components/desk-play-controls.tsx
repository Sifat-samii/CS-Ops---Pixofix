"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import {
  releaseTicketAction,
  takeTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import {
  RELEASE_REASON_MAX,
  RELEASE_REASON_MIN,
} from "../../lib/tickets/domain/release-reason";
import { PendingButton } from "./pending-button";

export function DeskPlayUpdated({ refreshedAt }: { refreshedAt: string }) {
  const [label, setLabel] = useState("Updated just now");

  useEffect(() => {
    const at = new Date(refreshedAt).getTime();
    const tick = () => {
      const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
      setLabel(seconds < 15 ? "Updated just now" : `Updated ${seconds}s ago`);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [refreshedAt]);

  return (
    <time className="text-xs text-muted" dateTime={refreshedAt}>
      {label}
    </time>
  );
}

export function ClaimTicketForm({
  disabled,
  emphasis = "primary",
  stretch = false,
  ticketId,
}: {
  disabled: boolean;
  emphasis?: "primary" | "quiet";
  stretch?: boolean;
  ticketId: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(
    async (previous: TicketActionState, formData: FormData) => {
      const result = await takeTicketAction(previous, formData);
      if (result.ok) {
        router.push(`/workspace/tickets/${ticketId}`);
      } else {
        router.refresh();
      }
      return result;
    },
    {} as TicketActionState,
  );
  return (
    <form action={action} className={stretch ? "min-w-0 flex-1 space-y-1" : "space-y-1"}>
      <input name="ticketId" type="hidden" value={ticketId} />
      <PendingButton
        aria-describedby={disabled ? "desk-claim-eligibility" : undefined}
        className={`ui-btn h-8 px-3 text-xs ${emphasis === "primary" ? "ui-btn-primary" : ""} ${stretch ? "w-full" : ""}`}
        disabled={disabled}
        pendingLabel="Claiming…"
      >
        Claim
      </PendingButton>
      {state.error ? (
        <p aria-live="polite" className="text-xs text-danger" role="status">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function ReleaseTicketForm({
  requireReason = false,
  ticketId,
}: {
  requireReason?: boolean;
  ticketId: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, action] = useActionState(
    releaseTicketAction,
    {} as TicketActionState,
  );
  const trimmed = reason.trim();
  const valid =
    trimmed.length >= RELEASE_REASON_MIN &&
    trimmed.length <= RELEASE_REASON_MAX;

  if (!requireReason) {
    return (
      <form action={action} className="space-y-1">
        <input name="ticketId" type="hidden" value={ticketId} />
        <PendingButton
          className="ui-btn h-8 px-3 text-xs"
          pendingLabel="Releasing…"
        >
          Release
        </PendingButton>
        {state.error ? (
          <p aria-live="polite" className="text-xs text-danger" role="status">
            {state.error}
          </p>
        ) : null}
      </form>
    );
  }

  if (!open) {
    return (
      <button
        className="ui-btn h-8 px-3 text-xs"
        onClick={() => setOpen(true)}
        type="button"
      >
        Release
      </button>
    );
  }

  return (
    <form action={action} className="w-56 space-y-1.5">
      <input name="ticketId" type="hidden" value={ticketId} />
      <textarea
        aria-label="Release reason"
        className="ui-field min-h-20 w-full resize-none px-2 py-1.5 text-xs"
        maxLength={RELEASE_REASON_MAX}
        minLength={RELEASE_REASON_MIN}
        name="reason"
        onChange={(event) => setReason(event.target.value)}
        placeholder="Why are you returning this?"
        required
        value={reason}
      />
      <div className="flex flex-wrap justify-end gap-1">
        <button
          className="ui-btn h-8 px-3 text-xs"
          onClick={() => {
            setOpen(false);
            setReason("");
          }}
          type="button"
        >
          Cancel
        </button>
        <PendingButton
          className="ui-btn ui-btn-primary h-8 px-3 text-xs"
          disabled={!valid}
          pendingLabel="Releasing…"
        >
          Release
        </PendingButton>
      </div>
      {state.error ? (
        <p aria-live="polite" className="text-xs text-danger" role="status">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
