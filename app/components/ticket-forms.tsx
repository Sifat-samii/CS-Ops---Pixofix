"use client";

import { useActionState } from "react";

import {
  assignTicketAction,
  changeStatusAction,
  replyToTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { PendingButton } from "./pending-button";
import type { TicketStatus } from "../../lib/tickets/domain/status";

const initialState: TicketActionState = {};

export function AssignTicketForm({
  agents,
  ticketId,
}: {
  agents: Array<{ id: string; name: string }>;
  ticketId: string;
}) {
  const [state, action] = useActionState(assignTicketAction, initialState);
  return (
    <form action={action} className="mt-3 flex flex-wrap gap-2">
      <input name="ticketId" type="hidden" value={ticketId} />
      <select
        className="ui-field flex-1 px-3 py-2 text-sm disabled:opacity-55"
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
      <PendingButton pendingLabel="Assigning…">Assign</PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function ReplyForm({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(replyToTicketAction, initialState);
  return (
    <form action={action} className="space-y-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      <textarea
        className="ui-field min-h-32 w-full px-3 py-2 text-sm disabled:opacity-55"
        name="textBody"
        placeholder="Write a reply. This is sent only after you click Send."
        required
      />
      <PendingButton pendingLabel="Sending…">Send reply</PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function StatusForm({
  ticketId,
  status,
}: {
  ticketId: string;
  status: TicketStatus;
}) {
  const [state, action] = useActionState(changeStatusAction, initialState);
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input name="ticketId" type="hidden" value={ticketId} />
      <select
        className="ui-field flex-1 px-3 py-2 text-sm"
        defaultValue={status}
        name="toStatus"
      >
        {["OPEN", "IN_PROGRESS", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"].map(
          (value) => (
            <option key={value} value={value}>
              {value.replaceAll("_", " ")}
            </option>
          ),
        )}
      </select>
      <PendingButton
        className="ui-btn px-3 py-2"
        pendingLabel="Updating…"
      >
        Update
      </PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

function ActionError({ message }: { message?: string }) {
  return (
    <p aria-live="polite" className="w-full text-sm text-danger">
      {message ?? ""}
    </p>
  );
}
