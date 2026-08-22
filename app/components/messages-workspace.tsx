"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { normalizeChannelName } from "../../lib/messages/domain";
import {
  createChannelAction,
  openDirectMessageAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";

const emptyState: MessageActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

export type MessagesWorkspacePerson = {
  id: string;
  name: string;
  employeeId: string;
};

export type MessagesWorkspaceRailItem = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  title: string;
  archived: boolean;
  unread: boolean;
  mentioned: boolean;
};

export function MessagesWorkspace({
  canManageChannels,
  initialConversationId,
  initialMessageId,
  people,
  rail,
  viewer,
}: {
  canManageChannels: boolean;
  initialConversationId?: string;
  initialMessageId?: string;
  people: MessagesWorkspacePerson[];
  rail: MessagesWorkspaceRailItem[];
  viewer: {
    id: string;
    name: string;
    employeeId: string;
    role: "ADMIN" | "CS_EXECUTIVE";
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>();
  const [loading] = useState(false);
  const [railItems, setRailItems] = useState(rail);
  const selectedId = initialConversationId;
  const channels = railItems.filter(
    (item) => item.type === "CHANNEL" && !item.archived,
  );
  const archived = railItems.filter(
    (item) => item.type === "CHANNEL" && item.archived,
  );
  const directs = railItems.filter((item) => item.type === "DIRECT");
  const selected = railItems.find((item) => item.id === selectedId);
  const selectedLabel = selected?.title ?? (selectedId ? "Conversation" : null);

  const [channelState, createChannel] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await createChannelAction(previous, formData);
      if (result.conversationId) {
        setError(undefined);
        const conversationId = result.conversationId;
        setRailItems((current) =>
          upsertRailItem(current, {
            id: conversationId,
            type: "CHANNEL",
            title: channelRailTitle(String(formData.get("name") ?? "")),
            archived: false,
            unread: false,
            mentioned: false,
          }),
        );
        router.replace(`?c=${encodeURIComponent(conversationId)}`);
      }
      return result;
    },
    emptyState,
  );
  const [directState, openDirect] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await openDirectMessageAction(previous, formData);
      if (result.conversationId) {
        setError(undefined);
        const conversationId = result.conversationId;
        const otherUserId = String(formData.get("otherUserId") ?? "");
        const person = people.find((item) => item.id === otherUserId);
        setRailItems((current) =>
          upsertRailItem(current, {
            id: conversationId,
            type: "DIRECT",
            title: person?.name ?? "Direct message",
            archived: false,
            unread: false,
            mentioned: false,
          }),
        );
        router.replace(`?c=${encodeURIComponent(conversationId)}`);
      }
      return result;
    },
    emptyState,
  );

  const peopleOptions = useMemo(
    () => people.filter((person) => person.id !== viewer.id),
    [people, viewer.id],
  );

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        kicker="Workspace"
        subtitle="Company channels and direct messages."
        title="Messages"
        titleId="page-title"
      />
      {error ? (
        <p className="mb-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="ui-panel space-y-6 p-4">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Channels</h2>
            {canManageChannels ? (
              <form action={createChannel} className="mt-3 space-y-2">
                <label className="sr-only" htmlFor="new-channel-name">
                  Channel name
                </label>
                <input
                  className={fieldClass}
                  id="new-channel-name"
                  maxLength={80}
                  name="name"
                  placeholder="New channel"
                  required
                  type="text"
                />
                <PendingButton
                  className="ui-btn ui-btn-primary w-full px-3 py-2"
                  pendingLabel="Creating…"
                >
                  New channel
                </PendingButton>
                <FormError message={channelState.error} />
              </form>
            ) : null}
            {channels.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No channels yet</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {channels.map((item) => (
                  <li key={item.id}>
                    <RailLink
                      highlighted={item.id === selectedId}
                      mentioned={item.mentioned}
                      title={item.title}
                      unread={item.unread}
                      href={`?c=${encodeURIComponent(item.id)}`}
                    />
                  </li>
                ))}
              </ul>
            )}
            {archived.length > 0 ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-xs font-medium text-muted">
                  Archived
                </summary>
                <ul className="mt-2 space-y-1">
                  {archived.map((item) => (
                    <li key={item.id}>
                      <RailLink
                        highlighted={item.id === selectedId}
                        mentioned={item.mentioned}
                        title={item.title}
                        unread={item.unread}
                        href={`?c=${encodeURIComponent(item.id)}`}
                      />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">
              Direct messages
            </h2>
            <form action={openDirect} className="mt-3 space-y-2">
              <label className="sr-only" htmlFor="dm-person">
                Start a direct message
              </label>
              <select
                className={fieldClass}
                defaultValue=""
                id="dm-person"
                name="otherUserId"
                required
              >
                <option disabled value="">
                  Choose a person
                </option>
                {peopleOptions.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name} · {person.employeeId}
                  </option>
                ))}
              </select>
              <PendingButton
                className="ui-btn w-full px-3 py-2"
                pendingLabel="Opening…"
              >
                Start a direct message
              </PendingButton>
              <FormError message={directState.error} />
            </form>
            {directs.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Start a direct message</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {directs.map((item) => (
                  <li key={item.id}>
                    <RailLink
                      highlighted={item.id === selectedId}
                      mentioned={item.mentioned}
                      title={item.title}
                      unread={item.unread}
                      href={`?c=${encodeURIComponent(item.id)}`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
        <div className="ui-panel min-h-[24rem] p-4">
          {loading ? (
            <div aria-busy="true" className="space-y-3" role="status">
              <div className="h-5 w-40 animate-pulse rounded bg-white/10" />
              <div className="h-16 animate-pulse rounded bg-white/5" />
              <div className="h-16 animate-pulse rounded bg-white/5" />
            </div>
          ) : selectedId ? (
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                {selectedLabel}
              </h2>
              {initialMessageId ? (
                <p className="mt-1 text-xs text-muted">
                  Message {initialMessageId}
                </p>
              ) : null}
              <p className="mt-4 text-sm text-muted">No messages yet</p>
            </div>
          ) : (
            <p className="text-sm text-muted">
              Open a channel or start a direct message.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function channelRailTitle(rawName: string): string {
  try {
    return `#${normalizeChannelName(rawName)}`;
  } catch {
    return `#${rawName.trim().toLowerCase().replace(/[\s_]+/g, "-")}`;
  }
}

function upsertRailItem(
  current: MessagesWorkspaceRailItem[],
  item: MessagesWorkspaceRailItem,
): MessagesWorkspaceRailItem[] {
  if (current.some((existing) => existing.id === item.id)) {
    return current;
  }
  return [...current, item];
}

function RailLink({
  href,
  highlighted,
  mentioned,
  title,
  unread,
}: {
  href: string;
  highlighted: boolean;
  mentioned: boolean;
  title: string;
  unread: boolean;
}) {
  return (
    <a
      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
        highlighted ? "bg-white/10" : "hover:bg-white/5"
      } ${unread ? "font-semibold" : ""}`}
      href={href}
    >
      <span className="min-w-0 truncate">{title}</span>
      {mentioned ? (
        <span className="shrink-0 text-xs text-accent" title="Mentioned">
          @
        </span>
      ) : null}
    </a>
  );
}
