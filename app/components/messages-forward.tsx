"use client";

import { useActionState } from "react";

import {
  forwardMessageAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { FormError } from "./form-error";
import { MessagesRichField } from "./messages-rich-textarea";
import { clearMessageDraft } from "./messages-text-editor-state";
import { MessagesModal } from "./messages-rail";
import { PendingButton } from "./pending-button";

const SELECT_CLASS = "ui-field w-full px-3 py-2 text-sm";

const emptyState: MessageActionState = {};

export function MessagesForward({
  channels,
  messageId,
  onClose,
  onForwarded,
  people,
}: {
  channels: Array<{ id: string; title: string }>;
  messageId: string;
  onClose: () => void;
  onForwarded: (conversationId: string) => void;
  people: Array<{ id: string; name: string; employeeId: string }>;
}) {
  const [state, action] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const destination = String(formData.get("destination") ?? "");
      formData.delete("destination");
      if (destination.startsWith("c:")) {
        formData.set("destinationConversationId", destination.slice(2));
      } else if (destination.startsWith("u:")) {
        formData.set("destinationUserId", destination.slice(2));
      }
      const result = await forwardMessageAction(previous, formData);
      if (result.conversationId && !result.error) {
        clearMessageDraft(`forward:${messageId}`);
        onForwarded(result.conversationId);
      }
      return result;
    },
    emptyState,
  );

  return (
    <MessagesModal
      onClose={onClose}
      subtitle="Copy this message into a channel or direct message"
      title="Forward"
    >
      <form action={action} className="space-y-4">
        <input name="messageId" type="hidden" value={messageId} />
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="forward-destination">
            Destination
          </label>
          <select
            className={SELECT_CLASS}
            defaultValue=""
            id="forward-destination"
            name="destination"
            required
          >
            <option disabled value="">
              Choose a channel or person
            </option>
            <optgroup label="Channels">
              {channels.map((channel) => (
                <option key={channel.id} value={`c:${channel.id}`}>
                  {channel.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="People">
              {people.map((person) => (
                <option key={person.id} value={`u:${person.id}`}>
                  {person.name} · {person.employeeId}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="forward-note">
            Note
          </label>
          <MessagesRichField
            draftKey={`forward:${messageId}`}
            id="forward-note"
            maxLength={8000}
            name="note"
            placeholder="Optional note"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
            Cancel
          </button>
          <PendingButton pendingLabel="Forwarding…">Forward</PendingButton>
        </div>
        <FormError message={state.error} />
      </form>
    </MessagesModal>
  );
}
