"use client";

import { useActionState } from "react";

import {
  setTicketAssigneeAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";

const initialState: TicketActionState = {};

export function TicketAssigneePicker({
  actorId,
  agents,
  assigneeId,
  ticketId,
}: {
  actorId: string;
  agents: Array<{ id: string; name: string; employeeId: string }>;
  assigneeId: string | null;
  ticketId: string;
}) {
  const [state, formAction] = useActionState(setTicketAssigneeAction, initialState);
  return (
    <form action={formAction}>
      <input name="ticketId" type="hidden" value={ticketId} />
      <label className="sr-only" htmlFor={`assignee-${ticketId}`}>
        Assignee
      </label>
      <select
        className="ui-field min-h-8 w-full px-2 py-1.5 text-sm shadow-sm"
        defaultValue={assigneeId ?? ""}
        id={`assignee-${ticketId}`}
        key={assigneeId ?? "unassigned"}
        name="assigneeId"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="">Unassigned</option>
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.id === actorId ? `${agent.name} (me)` : agent.name}
          </option>
        ))}
      </select>
      {state.error ? (
        <p aria-live="polite" className="mt-1 text-xs text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
