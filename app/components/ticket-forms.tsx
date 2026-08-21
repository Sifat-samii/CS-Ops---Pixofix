"use client";

import { useActionState, useState } from "react";

import {
  addInternalNoteAction,
  assignTicketAction,
  changeStatusAction,
  replyToTicketAction,
  updateTicketTriageAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import {
  INTAKE_CHANNELS,
  TICKET_CATEGORIES,
  type IntakeChannel,
  type TicketCategory,
} from "../../lib/tickets/domain/category";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { PendingButton } from "./pending-button";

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

export function ReplyForm({
  templates = [],
  ticketId,
}: {
  templates?: Array<{ id: string; title: string; body: string }>;
  ticketId: string;
}) {
  const [state, action] = useActionState(replyToTicketAction, initialState);
  const [draft, setDraft] = useState("");
  return (
    <form action={action} className="space-y-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      {templates.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {templates.map((template) => (
            <button
              className="ui-btn px-2.5 py-1 text-[13px]"
              key={template.id}
              onClick={() => {
                setDraft((current) =>
                  current ? `${current}\n${template.body}` : template.body,
                );
              }}
              type="button"
            >
              {template.title}
            </button>
          ))}
        </div>
      ) : null}
      <textarea
        className="ui-field min-h-32 w-full px-3 py-2 text-sm disabled:opacity-55"
        name="textBody"
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Write a reply. This is sent only after you click Send."
        required
        value={draft}
      />
      <PendingButton pendingLabel="Sending…">Send reply</PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function InternalNoteForm({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(addInternalNoteAction, initialState);
  return (
    <form action={action} className="space-y-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      <textarea
        className="ui-field min-h-20 w-full px-3 py-2 text-sm disabled:opacity-55"
        name="body"
        placeholder="Add an internal note. This is not sent to the customer."
        required
      />
      <PendingButton pendingLabel="Saving…">Add note</PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function TriageForm({
  actionable,
  category,
  clientDueLabel,
  intakeChannel,
  projectReference,
  ticketId,
}: {
  actionable: boolean;
  category: TicketCategory;
  clientDueLabel: string | null;
  intakeChannel: IntakeChannel;
  projectReference: string | null;
  ticketId: string;
}) {
  const [state, action] = useActionState(updateTicketTriageAction, initialState);
  return (
    <form action={action} className="space-y-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      <label className="block text-xs text-muted">
        Category
        <select
          className="ui-field mt-1 w-full px-3 py-2 text-sm"
          defaultValue={category}
          name="category"
        >
          {TICKET_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {value.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-muted">
        Intake
        <select
          className="ui-field mt-1 w-full px-3 py-2 text-sm"
          defaultValue={intakeChannel}
          name="intakeChannel"
        >
          {INTAKE_CHANNELS.map((value) => (
            <option key={value} value={value}>
              {value.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-muted">
        Project ref
        <input
          className="ui-field mt-1 w-full px-3 py-2 text-sm"
          defaultValue={projectReference ?? ""}
          name="projectReference"
        />
      </label>
      <label className="block text-xs text-muted">
        Client due note
        <input
          className="ui-field mt-1 w-full px-3 py-2 text-sm"
          defaultValue={clientDueLabel ?? ""}
          name="clientDueLabel"
        />
      </label>
      <label className="block text-xs text-muted">
        Queue
        <select
          className="ui-field mt-1 w-full px-3 py-2 text-sm"
          defaultValue={actionable ? "true" : "false"}
          name="actionable"
        >
          <option value="true">Work</option>
          <option value="false">Noise</option>
        </select>
      </label>
      <PendingButton pendingLabel="Saving…">Save triage</PendingButton>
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
