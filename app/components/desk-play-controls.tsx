"use client";

import { useActionState, useEffect, useState } from "react";

import {
  releaseTicketAction,
  takeTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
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
  ticketId,
}: {
  disabled: boolean;
  ticketId: string;
}) {
  const [state, action] = useActionState(takeTicketAction, {} as TicketActionState);
  return (
    <form action={action} className="space-y-1">
      <input name="ticketId" type="hidden" value={ticketId} />
      <PendingButton
        className="ui-btn ui-btn-primary h-8 px-3 text-xs"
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

export function ReleaseTicketForm({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(
    releaseTicketAction,
    {} as TicketActionState,
  );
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
