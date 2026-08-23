"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  replayFailedEmailEventsAction,
  updateExcludedSendersAction,
  type EmailEventsActionState,
} from "./actions";

const initialState: EmailEventsActionState = {};

function SubmitButton(props: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="ui-button-primary" disabled={pending} type="submit">
      {pending ? props.pendingLabel : props.label}
    </button>
  );
}

export function ReplayFailedEventsButton() {
  const [state, action] = useActionState(
    replayFailedEmailEventsAction,
    initialState,
  );

  return (
    <form action={action} className="flex flex-col gap-2">
      <SubmitButton label="Replay failed events" pendingLabel="Queueing…" />
      {state.error ? (
        <p className="text-sm text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="text-sm text-success" role="status">
          {state.success}
        </p>
      ) : null}
    </form>
  );
}

export function ExcludedSendersForm(props: { initialValue: string }) {
  const [state, action] = useActionState(
    updateExcludedSendersAction,
    initialState,
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-text-primary">Excluded senders</span>
        <span className="text-muted">
          One address per line. Inbound mail from these senders will not create
          tickets.
        </span>
        <textarea
          className="ui-input min-h-28 font-mono text-sm"
          defaultValue={props.initialValue}
          name="excludedSenders"
        />
      </label>
      <SubmitButton label="Save excluded senders" pendingLabel="Saving…" />
      {state.error ? (
        <p className="text-sm text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="text-sm text-success" role="status">
          {state.success}
        </p>
      ) : null}
    </form>
  );
}
