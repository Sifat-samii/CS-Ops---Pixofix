"use client";

import { useActionState } from "react";

import {
  assignTicketAction,
  reassignTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { PendingButton } from "./pending-button";

const initialState: TicketActionState = {};
const fieldClass = "ui-field h-8 min-w-0 flex-1 px-2.5 text-xs";
const buttonClass = "ui-btn ui-btn-primary h-8 px-3 text-xs";

function ActionError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p aria-live="polite" className="w-full text-sm text-danger" role="alert">
      {message}
    </p>
  );
}

export function AssignTicketForm({
  agents,
  ticketId,
}: {
  agents: Array<{ id: string; name: string }>;
  ticketId: string;
}) {
  const [state, action] = useActionState(assignTicketAction, initialState);
  return (
    <form action={action} className="flex min-w-0 flex-wrap items-center gap-2">
      <input name="ticketId" type="hidden" value={ticketId} />
      <select
        className={fieldClass}
        name="assigneeId"
        required
      >
        <option value="">Select agent…</option>
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name}
          </option>
        ))}
      </select>
      <PendingButton className={buttonClass} pendingLabel="Assigning…">
        Assign
      </PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function ReassignTicketForm({
  agents,
  ticketId,
}: {
  agents: Array<{ id: string; name: string }>;
  ticketId: string;
}) {
  const [state, action] = useActionState(reassignTicketAction, initialState);
  return (
    <form action={action} className="flex min-w-0 flex-wrap items-center gap-2">
      <input name="ticketId" type="hidden" value={ticketId} />
      <select className={fieldClass} name="assigneeId" required>
        <option value="">Reassign to…</option>
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name}
          </option>
        ))}
      </select>
      <PendingButton className={buttonClass} pendingLabel="Moving…">
        Move
      </PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}
