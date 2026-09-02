"use client";

import { useActionState } from "react";

import {
  addTicketFollowerAction,
  removeTicketFollowerAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { PendingButton } from "./pending-button";

const emptyState: TicketActionState = {};

const chipClass =
  "inline-flex max-w-full items-center gap-1 rounded-full bg-hover-fill px-2 py-0.5 text-xs font-medium text-text-primary";

export function TicketFollowersField({
  actorId,
  canManage,
  candidates,
  extras,
  ticketId,
}: {
  actorId: string;
  canManage: boolean;
  candidates: Array<{ id: string; name: string; employeeId: string }>;
  extras: Array<{ id: string; name: string; employeeId: string }>;
  ticketId: string;
}) {
  const [addState, addAction] = useActionState(addTicketFollowerAction, emptyState);
  const [removeState, removeAction] = useActionState(
    removeTicketFollowerAction,
    emptyState,
  );

  return (
    <div>
      {extras.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {extras.map((person) => (
            <li key={person.id}>
              {canManage ? (
                <form action={removeAction} className="inline-flex">
                  <input name="ticketId" type="hidden" value={ticketId} />
                  <input name="userId" type="hidden" value={person.id} />
                  <PendingButton
                    className={chipClass}
                    pendingLabel="…"
                    title={`Remove ${person.name}`}
                  >
                    {person.id === actorId ? `${person.name} (me)` : person.name}
                    <span aria-hidden className="text-muted">
                      ×
                    </span>
                    <span className="sr-only">Remove</span>
                  </PendingButton>
                </form>
              ) : (
                <span className={chipClass}>{person.name}</span>
              )}
            </li>
          ))}
        </ul>
      ) : canManage ? null : (
        <p className="text-xs text-muted">None</p>
      )}
      {canManage && candidates.length > 0 ? (
        <form action={addAction} className={extras.length > 0 ? "mt-1.5" : undefined}>
          <input name="ticketId" type="hidden" value={ticketId} />
          <label className="sr-only" htmlFor={`follower-${ticketId}`}>
            Add follower
          </label>
          <select
            className="ui-field min-h-8 w-full px-2 py-1.5 text-sm shadow-sm"
            defaultValue=""
            id={`follower-${ticketId}`}
            key={extras.map((person) => person.id).join(",") || "none"}
            name="userId"
            onChange={(event) => {
              if (event.currentTarget.value) {
                event.currentTarget.form?.requestSubmit();
              }
            }}
            required
          >
            <option value="">Add follower…</option>
            {candidates.map((person) => (
              <option key={person.id} value={person.id}>
                {person.id === actorId ? `${person.name} (me)` : person.name}
              </option>
            ))}
          </select>
        </form>
      ) : null}
      {candidates.length === 0 && canManage ? (
        <p className="mt-1 text-xs text-muted">Everyone is already following.</p>
      ) : null}
      {addState.error || removeState.error ? (
        <p className="mt-1 text-xs text-danger">{addState.error ?? removeState.error}</p>
      ) : null}
    </div>
  );
}
