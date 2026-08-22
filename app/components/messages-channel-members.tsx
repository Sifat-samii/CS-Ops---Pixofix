"use client";

import { Plus, UserMinus, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  addChannelMembersAction,
  listChannelMembersAction,
  removeChannelMemberAction,
} from "../(protected)/messages/actions";
import { avatarColor, personInitials } from "../../lib/team/server/presenters";
import { FormError } from "./form-error";
import { MessagesModal } from "./messages-rail";
import type { MessagesRailPerson } from "./messages-rail";

export type ChannelMember = MessagesRailPerson;

export function MessagesChannelMembers({
  addCandidates,
  canManage,
  conversationId,
  members,
  onMembersChange,
  onOpenChange,
  open: controlledOpen,
  showTrigger = true,
}: {
  addCandidates: MessagesRailPerson[];
  canManage: boolean;
  conversationId: string;
  members: ChannelMember[];
  onMembersChange: (members: ChannelMember[]) => void;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  showTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [addOpen, setAddOpen] = useState(false);
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);

  const memberIds = useMemo(() => new Set(members.map((member) => member.id)), [members]);
  const availableToAdd = addCandidates.filter((person) => !memberIds.has(person.id));

  function closeModal() {
    setOpen(false);
    setAddOpen(false);
    setSelectedAddIds([]);
    setError(undefined);
  }

  useEffect(() => {
    if (!open) {
      return;
    }
    void refreshMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when modal opens
  }, [open]);

  async function refreshMembers() {
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    const result = await listChannelMembersAction({}, formData);
    if (result.members) {
      onMembersChange(result.members);
    }
    return result;
  }

  async function removeMember(userId: string) {
    if (!window.confirm("Remove this person from the channel?")) {
      return;
    }
    setPending(true);
    setError(undefined);
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    formData.set("userId", userId);
    const result = await removeChannelMemberAction({}, formData);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.members) {
      onMembersChange(result.members);
    }
  }

  async function addSelectedMembers() {
    if (selectedAddIds.length === 0) {
      return;
    }
    setPending(true);
    setError(undefined);
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    for (const userId of selectedAddIds) {
      formData.append("userIds", userId);
    }
    const result = await addChannelMembersAction({}, formData);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.members) {
      onMembersChange(result.members);
    }
    setSelectedAddIds([]);
    setAddOpen(false);
  }

  function toggleAddCandidate(userId: string) {
    setSelectedAddIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  }

  return (
    <>
      {showTrigger ? (
        <button
          className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-elevated/50 px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border hover:bg-hover-fill hover:text-text-primary"
          onClick={() => {
            setOpen(true);
            void refreshMembers();
          }}
          type="button"
        >
          <Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {members.length} {members.length === 1 ? "member" : "members"}
        </button>
      ) : null}
      {open ? (
        <MessagesModal
          onClose={closeModal}
          subtitle={canManage ? "Add or remove channel members" : "People in this channel"}
          title="Channel members"
        >
          <ul className="max-h-64 space-y-1 overflow-y-auto" role="list">
            {members.map((member) => (
              <li
                className="flex items-center justify-between gap-2 rounded-md px-2 py-2 hover:bg-hover-fill"
                key={member.id}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-[10px] font-semibold text-white"
                    style={{ background: avatarColor(member.name) }}
                  >
                    {personInitials(member.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="truncate text-xs text-muted">{member.employeeId}</p>
                  </div>
                </div>
                {canManage && members.length > 1 ? (
                  <button
                    aria-label={`Remove ${member.name}`}
                    className="rounded p-1.5 text-muted transition-colors hover:bg-danger/15 hover:text-danger disabled:opacity-45"
                    disabled={pending}
                    onClick={() => {
                      void removeMember(member.id);
                    }}
                    type="button"
                  >
                    <UserMinus aria-hidden size={16} strokeWidth={1.75} />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {canManage ? (
            <div className="mt-4 border-t border-border pt-4">
              {addOpen ? (
                <div className="space-y-3">
                  {availableToAdd.length === 0 ? (
                    <p className="text-sm text-muted">Everyone active is already in this channel.</p>
                  ) : (
                    <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                      {availableToAdd.map((person) => (
                        <li key={person.id}>
                          <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover-fill">
                            <input
                              checked={selectedAddIds.includes(person.id)}
                              className="rounded border-border"
                              onChange={() => toggleAddCandidate(person.id)}
                              type="checkbox"
                            />
                            <span className="text-sm">
                              {person.name}{" "}
                              <span className="text-muted">· {person.employeeId}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      className="ui-btn px-3 py-2"
                      onClick={() => {
                        setAddOpen(false);
                        setSelectedAddIds([]);
                      }}
                      type="button"
                    >
                      Cancel
                    </button>
                    <button
                      className="ui-btn ui-btn-primary px-3 py-2 disabled:opacity-45"
                      disabled={pending || selectedAddIds.length === 0}
                      onClick={() => {
                        void addSelectedMembers();
                      }}
                      type="button"
                    >
                      Add selected
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-accent transition-colors hover:bg-hover-fill"
                  disabled={pending || availableToAdd.length === 0}
                  onClick={() => setAddOpen(true)}
                  type="button"
                >
                  <Plus aria-hidden size={16} strokeWidth={1.75} />
                  Add people
                </button>
              )}
            </div>
          ) : null}
          <div className="mt-3 flex justify-end">
            <button className="ui-btn px-3 py-2" onClick={closeModal} type="button">
              Close
            </button>
          </div>
          <FormError message={error} />
        </MessagesModal>
      ) : null}
    </>
  );
}
