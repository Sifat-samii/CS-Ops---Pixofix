"use client";

import { useActionState } from "react";

import { FormError } from "../../components/form-error";
import { PendingButton } from "../../components/pending-button";
import {
  markNotificationReadAction,
  type NotificationActionState,
} from "./actions";

const initialState: NotificationActionState = {};

export function MarkNotificationReadButton({
  notificationId,
}: {
  notificationId: string;
}) {
  const [state, action] = useActionState(
    markNotificationReadAction,
    initialState,
  );

  return (
    <form action={action} className="shrink-0">
      <input name="notificationId" type="hidden" value={notificationId} />
      <PendingButton
        className="ui-btn-secondary text-xs"
        pendingLabel="Saving…"
        type="submit"
      >
        Mark read
      </PendingButton>
      <FormError message={state.error} />
    </form>
  );
}
