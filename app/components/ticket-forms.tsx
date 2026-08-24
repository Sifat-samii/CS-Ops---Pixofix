"use client";

import { useActionState, useState } from "react";

import {
  addInternalNoteAction,
  applyAiTriageAction,
  assignTicketAction,
  changeStatusAction,
  replyToTicketAction,
  reassignTicketAction,
  updateTicketTriageAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import {
  INTAKE_CHANNELS,
  TICKET_CATEGORIES,
  type IntakeChannel,
  type TicketCategory,
} from "../../lib/tickets/domain/category";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";
import { needsFirstResponse } from "../../lib/tickets/domain/first-response";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import {
  renderTemplate,
  type TemplateMergeContext,
} from "../../lib/tickets/domain/template-merge";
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

export function ReassignTicketForm({
  agents,
  ticketId,
}: {
  agents: Array<{ id: string; name: string }>;
  ticketId: string;
}) {
  const [state, action] = useActionState(reassignTicketAction, initialState);
  return (
    <form action={action} className="mt-3 flex flex-wrap gap-2">
      <input name="ticketId" type="hidden" value={ticketId} />
      <select className="ui-field flex-1 px-3 py-2 text-sm" name="assigneeId" required>
        <option value="">Reassign to…</option>
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name}
          </option>
        ))}
      </select>
      <PendingButton pendingLabel="Moving…">Move</PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function ReplyForm({
  draft,
  mergeContext,
  onDraftChange,
  replyBlocked = false,
  templates = [],
  ticketId,
}: {
  draft: string;
  mergeContext?: TemplateMergeContext;
  onDraftChange: (value: string) => void;
  replyBlocked?: boolean;
  templates?: Array<{ id: string; title: string; body: string }>;
  ticketId: string;
}) {
  const [state, action] = useActionState(replyToTicketAction, initialState);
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
                const body = mergeContext
                  ? renderTemplate(template.body, mergeContext)
                  : template.body;
                onDraftChange(draft ? `${draft}\n${body}` : body);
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
        onChange={(event) => onDraftChange(event.target.value)}
        placeholder="Write a reply. This is sent only after you click Send."
        required
        value={draft}
      />
      <PendingButton
        disabled={replyBlocked}
        pendingLabel="Sending…"
        title={
          replyBlocked
            ? "Another person is drafting a reply on this ticket."
            : undefined
        }
      >
        Send reply
      </PendingButton>
      <ActionError message={state.error} />
    </form>
  );
}

export function TicketConversationSection({
  firstRespondedAt,
  actionable,
  mergeContext,
  onDraftActivity,
  replyBlocked = false,
  suggestedReply,
  templates,
  ticketId,
}: {
  firstRespondedAt: Date | null;
  actionable: boolean;
  mergeContext?: TemplateMergeContext;
  onDraftActivity?: (draft: string) => void;
  replyBlocked?: boolean;
  suggestedReply: string | null;
  templates: Array<{ id: string; title: string; body: string }>;
  ticketId: string;
}) {
  const [draft, setDraft] = useState("");
  const showFirstResponse = needsFirstResponse({
    actionable,
    firstRespondedAt,
  });
  const updateDraft = (value: string) => {
    setDraft(value);
    onDraftActivity?.(value);
  };

  return (
    <div className="space-y-4">
      {showFirstResponse ? (
        <div className="rounded-xl border border-warning/30 bg-warning/10 p-4">
          <h3 className="text-sm font-semibold text-warning">
            First response needed
          </h3>
          <p className="mt-1 text-sm text-muted">
            Review the suggested reply below, insert it into your draft, edit if
            needed, then click Send reply. Nothing is sent automatically.
          </p>
          {suggestedReply ? (
            <div className="mt-3 space-y-2">
              <p className="whitespace-pre-wrap text-sm">{suggestedReply}</p>
              <button
                className="ui-btn px-2.5 py-1 text-[13px]"
                onClick={() => {
                  updateDraft(
                    draft ? `${draft}\n${suggestedReply}` : suggestedReply,
                  );
                }}
                type="button"
              >
                Insert suggested reply
              </button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">
              Advisory AI has not suggested a reply yet.
            </p>
          )}
        </div>
      ) : null}
      <ReplyForm
        draft={draft}
        mergeContext={mergeContext}
        onDraftChange={updateDraft}
        replyBlocked={replyBlocked}
        templates={templates}
        ticketId={ticketId}
      />
      <InternalNoteForm ticketId={ticketId} />
    </div>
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
        {[
          "OPEN",
          "IN_PROGRESS",
          "PENDING_CUSTOMER",
          "ON_HOLD",
          "RESOLVED",
          "CLOSED",
        ].map((value) => (
          <option key={value} value={value}>
            {value.replaceAll("_", " ")}
          </option>
        ))}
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
