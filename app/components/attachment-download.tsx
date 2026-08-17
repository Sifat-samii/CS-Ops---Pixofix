"use client";

import { useActionState } from "react";

import {
  requestAttachmentDownloadAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { PendingButton } from "./pending-button";

const initialState: TicketActionState = {};

export function AttachmentDownloadForm({
  attachmentId,
}: {
  attachmentId: string;
}) {
  const [state, action] = useActionState(
    requestAttachmentDownloadAction,
    initialState,
  );
  return (
    <form action={action} className="mt-2">
      <input name="attachmentId" type="hidden" value={attachmentId} />
      <PendingButton
        className="ui-btn px-3 py-1.5 text-xs"
        pendingLabel="Preparing…"
      >
        Download
      </PendingButton>
      {state.error ? (
        <p className="mt-2 text-xs text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.downloadUrl ? (
        <p className="mt-2 text-xs text-muted">
          Signed link ready for {state.downloadUrl.split("?")[0]}
        </p>
      ) : null}
    </form>
  );
}
