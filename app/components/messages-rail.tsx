"use client";

import { X } from "lucide-react";
import { useActionState, useEffect, useState, type ReactNode } from "react";

import {
  createChannelAction,
  openDirectMessageAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { normalizeChannelName } from "../../lib/messages/domain";
import { FormError } from "./form-error";
import { MessagesErrorBanner, MessagesSkeleton } from "./messages-timeline";
import { PendingButton } from "./pending-button";

const emptyState: MessageActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

export type MessagesRailPerson = {
  id: string;
  name: string;
  employeeId: string;
};

export type MessagesRailItem = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  title: string;
  archived: boolean;
  unread: boolean;
  mentioned: boolean;
};

export function channelRailTitle(rawName: string): string {
  try {
    return `#${normalizeChannelName(rawName)}`;
  } catch {
    return `#${rawName.trim().toLowerCase().replace(/[\s_]+/g, "-")}`;
  }
}

export function upsertRailItem(
  current: MessagesRailItem[],
  item: MessagesRailItem,
): MessagesRailItem[] {
  if (current.some((existing) => existing.id === item.id)) {
    return current;
  }
  return [...current, item];
}

export function MessagesRail({
  canManageChannels,
  error,
  loading,
  onRetry,
  onSelect,
  people,
  rail,
  selectedId,
  viewerId,
}: {
  canManageChannels: boolean;
  error?: string;
  loading: boolean;
  onRetry: () => void;
  onSelect: (conversationId: string, item?: MessagesRailItem) => void;
  people: MessagesRailPerson[];
  rail: MessagesRailItem[];
  selectedId?: string;
  viewerId: string;
}) {
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const matches = (item: MessagesRailItem) =>
    needle.length === 0 || item.title.toLowerCase().includes(needle);
  const channels = rail.filter(
    (item) => item.type === "CHANNEL" && !item.archived && matches(item),
  );
  const archived = rail.filter(
    (item) => item.type === "CHANNEL" && item.archived && matches(item),
  );
  const directs = rail.filter((item) => item.type === "DIRECT" && matches(item));
  const peopleOptions = people.filter((person) => person.id !== viewerId);

  return (
    <aside className="ui-panel flex min-h-[24rem] min-w-0 flex-col overflow-hidden">
      <div className="shrink-0 space-y-3 border-b border-border p-4">
        <label className="sr-only" htmlFor="messages-rail-filter">
          Filter conversations
        </label>
        <input
          className={fieldClass}
          id="messages-rail-filter"
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter"
          type="search"
          value={filter}
        />
      </div>
      {error ? <MessagesErrorBanner message={error} onRetry={onRetry} /> : null}
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        {loading && rail.length === 0 ? (
          <MessagesSkeleton label="Loading conversations" />
        ) : (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-tight">Channels</h2>
                {canManageChannels ? (
                  <NewChannelButton onCreated={onSelect} />
                ) : null}
              </div>
              {channels.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No channels yet</p>
              ) : (
                <ul className="mt-3 space-y-1">
                  {channels.map((item) => (
                    <li key={item.id}>
                      <RailButton
                        highlighted={item.id === selectedId}
                        item={item}
                        onSelect={onSelect}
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
                        <RailButton
                          highlighted={item.id === selectedId}
                          item={item}
                          onSelect={onSelect}
                        />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-tight">
                  Direct messages
                </h2>
                <NewMessageButton onOpened={onSelect} people={peopleOptions} />
              </div>
              {directs.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Start a direct message</p>
              ) : (
                <ul className="mt-3 space-y-1">
                  {directs.map((item) => (
                    <li key={item.id}>
                      <RailButton
                        highlighted={item.id === selectedId}
                        item={item}
                        onSelect={onSelect}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

function RailButton({
  highlighted,
  item,
  onSelect,
}: {
  highlighted: boolean;
  item: MessagesRailItem;
  onSelect: (conversationId: string, item?: MessagesRailItem) => void;
}) {
  return (
    <button
      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
        highlighted ? "bg-white/10" : "hover:bg-white/5"
      } ${item.unread ? "font-semibold" : ""}`}
      onClick={() => onSelect(item.id, item)}
      type="button"
    >
      <span className="min-w-0 truncate">{item.title}</span>
      {item.mentioned ? (
        <span className="shrink-0 text-xs text-accent" title="Mention">
          @
        </span>
      ) : null}
    </button>
  );
}

function NewChannelButton({
  onCreated,
}: {
  onCreated: (conversationId: string, item?: MessagesRailItem) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="ui-btn ui-btn-primary px-2 py-1 text-xs"
        onClick={() => setOpen(true)}
        type="button"
      >
        New channel
      </button>
      {open ? (
        <NewChannelModal
          onClose={() => setOpen(false)}
          onCreated={(id, item) => {
            onCreated(id, item);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function NewChannelModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (conversationId: string, item?: MessagesRailItem) => void;
}) {
  const [state, action] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await createChannelAction(previous, formData);
      if (result.conversationId) {
        onCreated(result.conversationId, {
          id: result.conversationId,
          type: "CHANNEL",
          title: channelRailTitle(String(formData.get("name") ?? "")),
          archived: false,
          unread: false,
          mentioned: false,
        });
      }
      return result;
    },
    emptyState,
  );
  return (
    <MessagesModal
      onClose={onClose}
      subtitle="Named company-wide room"
      title="New channel"
    >
      <form action={action} className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="new-channel-name">
            Channel name
          </label>
          <input
            className={fieldClass}
            id="new-channel-name"
            maxLength={80}
            name="name"
            placeholder="shift-handoff"
            required
            type="text"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
            Cancel
          </button>
          <PendingButton pendingLabel="Creating…">Create channel</PendingButton>
        </div>
        <FormError message={state.error} />
      </form>
    </MessagesModal>
  );
}

function NewMessageButton({
  onOpened,
  people,
}: {
  onOpened: (conversationId: string, item?: MessagesRailItem) => void;
  people: MessagesRailPerson[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="ui-btn px-2 py-1 text-xs"
        onClick={() => setOpen(true)}
        type="button"
      >
        New message
      </button>
      {open ? (
        <NewMessageModal
          onClose={() => setOpen(false)}
          onOpened={(id, item) => {
            onOpened(id, item);
            setOpen(false);
          }}
          people={people}
        />
      ) : null}
    </>
  );
}

function NewMessageModal({
  onClose,
  onOpened,
  people,
}: {
  onClose: () => void;
  onOpened: (conversationId: string, item?: MessagesRailItem) => void;
  people: MessagesRailPerson[];
}) {
  const [error, setError] = useState<string | undefined>();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function openDirect(person: MessagesRailPerson) {
    setPendingId(person.id);
    setError(undefined);
    const formData = new FormData();
    formData.set("otherUserId", person.id);
    const result = await openDirectMessageAction({}, formData);
    setPendingId(null);
    if (result.conversationId) {
      onOpened(result.conversationId, {
        id: result.conversationId,
        type: "DIRECT",
        title: person.name,
        archived: false,
        unread: false,
        mentioned: false,
      });
      return;
    }
    setError(result.error);
  }

  return (
    <MessagesModal
      onClose={onClose}
      subtitle="1:1 conversation with one person"
      title="New message"
    >
      {people.length === 0 ? (
        <p className="text-sm text-muted">Start a direct message</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto" role="listbox">
          {people.map((person) => (
            <li key={person.id}>
              <button
                aria-selected={pendingId === person.id}
                className="flex w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5 disabled:opacity-55"
                disabled={pendingId !== null}
                onClick={() => {
                  void openDirect(person);
                }}
                role="option"
                type="button"
              >
                {person.name} · {person.employeeId}
              </button>
            </li>
          ))}
        </ul>
      )}
      <FormError message={error} />
    </MessagesModal>
  );
}

export function MessagesModal({
  children,
  onClose,
  subtitle,
  title,
}: {
  children: ReactNode;
  onClose: () => void;
  subtitle: string;
  title: string;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        aria-labelledby="messages-modal-title"
        aria-modal="true"
        className="ui-panel w-full max-w-md p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="messages-modal-title">
              {title}
            </h2>
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1 text-muted hover:bg-white/5"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
