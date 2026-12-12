"use client";

import { useActionState, type ReactNode } from "react";
import Link from "next/link";

import {
  mutateTicketTagsAction,
  updateTicketPriorityAction,
  updateTicketTriageAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import {
  INTAKE_CHANNELS,
  typeSelectOptions,
  type IntakeChannel,
  type TicketCategory,
} from "../../lib/tickets/domain/category";
import {
  categoryLabel,
  intakeChannelLabel,
} from "../../lib/tickets/domain/category-labels";
import { TICKET_PRIORITIES, priorityLabel, type TicketPriority } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { TicketAssigneePicker } from "./ticket-assignee-picker";
import { TicketFollowersField } from "./ticket-followers-field";
import { PendingButton } from "./pending-button";

const emptyState: TicketActionState = {};

export function TicketMetadataPanel({
  actorId,
  agents,
  canAssign,
  canWork,
  followerCandidates,
  followers,
  ticket,
}: {
  actorId: string;
  agents: Array<{ id: string; name: string; employeeId: string }>;
  canAssign: boolean;
  canWork: boolean;
  followerCandidates: Array<{ id: string; name: string; employeeId: string }>;
  followers: Array<{ id: string; name: string; employeeId: string }>;
  ticket: {
    id: string;
    customerEmail: string;
    customerName: string | null;
    status: TicketStatus;
    priority: TicketPriority;
    category: TicketCategory;
    intakeChannel: IntakeChannel;
    actionable: boolean;
    projectReference: string | null;
    clientDueLabel: string | null;
    tags: string[];
    assignee: { id: string; name: string } | null;
    client: { id: string; internalName: string } | null;
  };
}) {
  const triageKey = [
    ticket.category,
    ticket.intakeChannel,
    ticket.actionable,
    ticket.projectReference ?? "",
    ticket.clientDueLabel ?? "",
  ].join("|");
  return (
    <div className="px-3.5 py-3">
      <Property label="Requester">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-5">
            {ticket.customerName?.trim() || "Name not available"}
          </p>
          <p className="truncate text-xs leading-4 text-muted">{ticket.customerEmail}</p>
          {ticket.client ? (
            <Link
              className="mt-0.5 inline-block truncate text-xs font-medium text-accent hover:underline"
              href={`/clients/${ticket.client.id}`}
            >
              {ticket.client.internalName}
            </Link>
          ) : (
            <p className="mt-0.5 text-xs text-muted">No linked client</p>
          )}
        </div>
      </Property>
      <Property label="Assignee">
        {canAssign ? (
          <TicketAssigneePicker
            actorId={actorId}
            agents={agents}
            assigneeId={ticket.assignee?.id ?? null}
            ticketId={ticket.id}
          />
        ) : (
          <p className="text-sm">{ticket.assignee?.name ?? "Unassigned"}</p>
        )}
      </Property>
      <Property label="Followers">
        <TicketFollowersField
          actorId={actorId}
          canManage={canAssign}
          candidates={followerCandidates}
          extras={followers}
          ticketId={ticket.id}
        />
      </Property>
      <Property label="Tags">
        {canWork ? (
          <TagEditor tags={ticket.tags} ticketId={ticket.id} />
        ) : ticket.tags.length === 0 ? (
          <p className="text-xs text-muted">None</p>
        ) : (
          <ul className="flex flex-wrap gap-1">
            {ticket.tags.map((tag) => (
              <li
                className="inline-flex items-center rounded-full bg-hover-fill px-2 py-0.5 text-xs font-medium"
                key={tag}
              >
                {tag}
              </li>
            ))}
          </ul>
        )}
      </Property>
      <Property label="Type">
        {canWork ? (
          <TypeOrTopicForm
            key={triageKey}
            actionable={ticket.actionable}
            category={ticket.category}
            clientDueLabel={ticket.clientDueLabel}
            field="category"
            intakeChannel={ticket.intakeChannel}
            projectReference={ticket.projectReference}
            ticketId={ticket.id}
          />
        ) : (
          <p className="text-sm">{categoryLabel(ticket.category)}</p>
        )}
      </Property>
      <Property label="Priority">
        {canWork ? (
          <PriorityForm
            key={ticket.priority}
            priority={ticket.priority}
            ticketId={ticket.id}
          />
        ) : (
          <p className="text-sm">{priorityLabel(ticket.priority)}</p>
        )}
      </Property>
      <Property label="Topic">
        {canWork ? (
          <TypeOrTopicForm
            key={triageKey}
            actionable={ticket.actionable}
            category={ticket.category}
            clientDueLabel={ticket.clientDueLabel}
            field="intakeChannel"
            intakeChannel={ticket.intakeChannel}
            projectReference={ticket.projectReference}
            ticketId={ticket.id}
          />
        ) : (
          <p className="text-sm">{intakeChannelLabel(ticket.intakeChannel)}</p>
        )}
      </Property>
    </div>
  );
}

function Property({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-border/50 py-3 last:border-b-0">
      <h2 className="text-[11px] font-medium tracking-wide text-muted">{label}</h2>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function PriorityForm({
  ticketId,
  priority,
}: {
  ticketId: string;
  priority: TicketPriority;
}) {
  const [state, action, isPending] = useActionState(updateTicketPriorityAction, emptyState);
  return (
    <form action={action}>
      <input name="ticketId" type="hidden" value={ticketId} />
      <label className="sr-only" htmlFor={`priority-${ticketId}`}>
        Priority
      </label>
      <select
        className="ui-field min-h-8 w-full px-2 py-1.5 text-sm shadow-sm"
        aria-busy={isPending}
        defaultValue={priority}
        disabled={isPending}
        id={`priority-${ticketId}`}
        name="priority"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {TICKET_PRIORITIES.map((value) => (
          <option key={value} value={value}>
            {priorityLabel(value)}
          </option>
        ))}
      </select>
      {state.error ? <p className="mt-1 text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

function TypeOrTopicForm({
  actionable,
  category,
  clientDueLabel,
  field,
  intakeChannel,
  projectReference,
  ticketId,
}: {
  actionable: boolean;
  category: TicketCategory;
  clientDueLabel: string | null;
  field: "category" | "intakeChannel";
  intakeChannel: IntakeChannel;
  projectReference: string | null;
  ticketId: string;
}) {
  const [state, action, isPending] = useActionState(updateTicketTriageAction, emptyState);
  const selectId = `${field}-${ticketId}`;
  return (
    <form action={action}>
      <input name="ticketId" type="hidden" value={ticketId} />
      <input name="actionable" type="hidden" value={actionable ? "true" : "false"} />
      <input name="projectReference" type="hidden" value={projectReference ?? ""} />
      <input name="clientDueLabel" type="hidden" value={clientDueLabel ?? ""} />
      {field === "category" ? (
        <input name="intakeChannel" type="hidden" value={intakeChannel} />
      ) : (
        <input name="category" type="hidden" value={category} />
      )}
      <label className="sr-only" htmlFor={selectId}>
        {field === "category" ? "Type" : "Topic"}
      </label>
      <select
        className="ui-field min-h-8 w-full px-2 py-1.5 text-sm shadow-sm"
        aria-busy={isPending}
        defaultValue={field === "category" ? category : intakeChannel}
        disabled={isPending}
        id={selectId}
        name={field}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {field === "category"
          ? typeSelectOptions(category).map((value) => (
              <option key={value} value={value}>
                {categoryLabel(value)}
              </option>
            ))
          : INTAKE_CHANNELS.map((value) => (
              <option key={value} value={value}>
                {intakeChannelLabel(value)}
              </option>
            ))}
      </select>
      {state.error ? <p className="mt-1 text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

function TagEditor({ ticketId, tags }: { ticketId: string; tags: string[] }) {
  const [addState, addAction] = useActionState(mutateTicketTagsAction, emptyState);
  const [removeState, removeAction] = useActionState(
    mutateTicketTagsAction,
    emptyState,
  );
  return (
    <div className="space-y-1.5">
      {tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <li key={tag}>
              <form action={removeAction} className="inline-flex">
                <input name="ticketId" type="hidden" value={ticketId} />
                <input name="remove" type="hidden" value={tag} />
                <PendingButton
                  className="inline-flex items-center gap-1 rounded-full bg-hover-fill px-2 py-0.5 text-xs font-medium"
                  pendingLabel="…"
                >
                  {tag}
                  <span aria-hidden className="text-muted">
                    ×
                  </span>
                </PendingButton>
              </form>
            </li>
          ))}
        </ul>
      ) : null}
      <form action={addAction}>
        <input name="ticketId" type="hidden" value={ticketId} />
        <label className="sr-only" htmlFor={`tag-${ticketId}`}>
          Add tag
        </label>
        <input
          className="ui-field min-h-8 w-full px-2 py-1.5 text-sm shadow-sm"
          id={`tag-${ticketId}`}
          name="add"
          placeholder="Add tag"
        />
      </form>
      {addState.error || removeState.error ? (
        <p className="text-xs text-danger">{addState.error ?? removeState.error}</p>
      ) : null}
    </div>
  );
}
