"use client";

import { useActionState } from "react";

import {
  reviewProfileEditRequestAction,
  type OwnProfileActionState,
} from "../(protected)/profile/edit-actions";
import { PendingButton } from "./pending-button";

const initialState: OwnProfileActionState = {};

export function ProfileEditRequestReview({
  requestId,
  userName,
  employeeId,
}: {
  requestId: string;
  userName: string;
  employeeId: string;
}) {
  const [state, action] = useActionState(
    reviewProfileEditRequestAction,
    initialState,
  );

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
      <div>
        <p className="text-sm font-medium">
          {userName} <span className="font-mono text-muted">{employeeId}</span>
        </p>
        <p className="text-xs text-danger">{state.error ?? ""}</p>
      </div>
      <form action={action} className="flex gap-2">
        <input name="requestId" type="hidden" value={requestId} />
        <PendingButton name="decision" pendingLabel="Saving..." value="APPROVED">
          Approve
        </PendingButton>
        <button
          className="ui-btn px-3 py-2 text-danger"
          name="decision"
          type="submit"
          value="REJECTED"
        >
          Reject
        </button>
      </form>
    </li>
  );
}