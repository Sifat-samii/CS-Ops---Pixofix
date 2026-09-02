"use client";

import { useActionState } from "react";

import {
  applyAiTriageAction,
  updateTicketTriageAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import {
  type IntakeChannel,
  type TicketCategory,
} from "../../lib/tickets/domain/category";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import { PendingButton } from "./pending-button";

const initialState: TicketActionState = {};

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

export function ApplyAiTriageForm({
  currentCategory,
  currentPriority,
  insight,
  ticketId,
}: {
  currentCategory: TicketCategory;
  currentPriority: TicketPriority;
  insight: {
    id: string;
    category: string | null;
    priority: TicketPriority | null;
    summary: string | null;
  };
  ticketId: string;
}) {
  const [state, action] = useActionState(applyAiTriageAction, initialState);
  return (
    <form action={action} className="space-y-3 border-t border-white/10 pt-3">
      <input name="ticketId" type="hidden" value={ticketId} />
      <input name="insightId" type="hidden" value={insight.id} />
      <p className="text-xs text-muted">
        Category: {categoryLabel(currentCategory)} →{" "}
        {insight.category ?? "unchanged"}
      </p>
      <p className="text-xs text-muted">
        Priority: {currentPriority} → {insight.priority ?? "unchanged"}
      </p>
      {insight.summary ? (
        <p className="text-sm text-muted">{insight.summary}</p>
      ) : null}
      <PendingButton pendingLabel="Applying…">Apply AI triage</PendingButton>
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
      <input name="category" type="hidden" value={category} />
      <input name="intakeChannel" type="hidden" value={intakeChannel} />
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
