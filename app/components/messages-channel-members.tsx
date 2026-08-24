"use client";

import { Users } from "lucide-react";
import { useEffect, useState } from "react";

import { listChannelMembersAction } from "../(protected)/messages/actions";
import { MessagesModal } from "./messages-rail";
import type { MessagesRailPerson } from "./messages-rail";
import { PresenceAvatar, PresenceLabel } from "./presence-mark";
import { UserAvatar } from "./user-avatar";

export type ChannelMember = MessagesRailPerson;

export function MessagesChannelMembers({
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

  useEffect(() => {
    if (!open) {
      return;
    }
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    void listChannelMembersAction({}, formData).then((result) => {
      if (result.members) {
        onMembersChange(result.members);
      }
    });
  }, [conversationId, onMembersChange, open]);

  return (
    <>
      {showTrigger ? (
        <button
          className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-elevated/50 px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border hover:bg-hover-fill hover:text-text-primary"
          onClick={() => setOpen(true)}
          type="button"
        >
          <Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {members.length} {members.length === 1 ? "member" : "members"}
        </button>
      ) : null}
      {open ? (
        <MessagesModal
          onClose={() => setOpen(false)}
          subtitle="Every active team member belongs to company channels"
          title="Channel members"
        >
          <ul className="max-h-64 space-y-1 overflow-y-auto" role="list">
            {members.map((member) => (
              <li
                className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-hover-fill"
                key={member.id}
              >
                <PresenceAvatar pipSize="sm" userId={member.id}>
                  <UserAvatar className="h-8 w-8 rounded-md text-[10px]" name={member.name} userId={member.id} />
                </PresenceAvatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{member.name}</p>
                  <p className="truncate text-xs text-muted">
                    {member.employeeId}
                  </p>
                  <PresenceLabel
                    className="block truncate text-[11px] text-muted"
                    userId={member.id}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end">
            <button
              className="ui-btn px-3 py-2"
              onClick={() => setOpen(false)}
              type="button"
            >
              Close
            </button>
          </div>
        </MessagesModal>
      ) : null}
    </>
  );
}
