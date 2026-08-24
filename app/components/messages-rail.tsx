"use client";

import {
  ChevronDown,
  Hash,
  Lock,
  MessageSquare,
  Plus,
  Star,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useActionState,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  createChannelAction,
  openDirectMessageAction,
  setConversationStarredAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { normalizeChannelName } from "../../lib/messages/domain";
import { FormError } from "./form-error";
import { MessagesErrorBanner, MessagesSkeleton } from "./messages-timeline";
import { PendingButton } from "./pending-button";
import { PresenceAvatar, PresenceLabel } from "./presence-mark";
import { UserAvatar } from "./user-avatar";

const emptyState: MessageActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

const RAIL_ROW =
  "group/rail relative flex w-full items-center gap-2 rounded-md py-[3px] pr-7 pl-8 text-left text-[13px] leading-5 transition-colors duration-150";
const RAIL_ROW_IDLE = "text-muted hover:bg-hover-fill/80 hover:text-text-primary";
const RAIL_ROW_ACTIVE =
  "bg-accent/12 font-semibold text-text-primary before:absolute before:inset-y-0.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent";
const RAIL_ROW_UNREAD = "font-semibold text-text-primary";

export type MessagesRailPerson = {
  id: string;
  name: string;
  employeeId: string;
};

export type MessagesRailItem = {
  id: string;
  type: "CHANNEL" | "DIRECT";
  title: string;
  topic: string | null;
  archived: boolean;
  unread: boolean;
  mentioned: boolean;
  starred: boolean;
  defaultStarred: boolean;
  otherUserId: string | null;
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

function channelDisplayName(title: string): string {
  return title.startsWith("#") ? title.slice(1) : title;
}

export function MessagesRail({
  canManageChannels,
  error,
  loading,
  onRetry,
  onSelect,
  onStarChange,
  people,
  rail,
  search,
  selectedId,
  viewerId,
}: {
  canManageChannels: boolean;
  error?: string;
  loading: boolean;
  onRetry: () => void;
  onSelect: (conversationId: string, item?: MessagesRailItem) => void;
  onStarChange: (
    conversationId: string,
    starred: boolean,
    defaultStarred: boolean,
  ) => void;
  people: MessagesRailPerson[];
  rail: MessagesRailItem[];
  search?: ReactNode;
  selectedId?: string;
  viewerId: string;
}) {
  const [starredOpen, setStarredOpen] = useState(true);
  const [channelsOpen, setChannelsOpen] = useState(true);
  const [directsOpen, setDirectsOpen] = useState(true);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [starDropActive, setStarDropActive] = useState(false);

  const toggleStar = useCallback(
    async (item: MessagesRailItem, nextStarred = !item.starred) => {
      const nextDefault =
        canManageChannels && item.type === "CHANNEL"
          ? nextStarred
          : item.defaultStarred;
      onStarChange(item.id, nextStarred, nextDefault);
      const formData = new FormData();
      formData.set("conversationId", item.id);
      formData.set("starred", String(nextStarred));
      const result = await setConversationStarredAction({}, formData);
      if (result.error) {
        onRetry();
        return;
      }
      onStarChange(
        item.id,
        result.starred ?? nextStarred,
        result.defaultStarred ?? nextDefault,
      );
    },
    [canManageChannels, onRetry, onStarChange],
  );

  const starFromDrop = useCallback(
    (conversationId: string) => {
      const item = rail.find((candidate) => candidate.id === conversationId);
      if (item && !item.starred) {
        void toggleStar(item, true);
      }
    },
    [rail, toggleStar],
  );

  const starredItems = rail.filter((item) => item.starred);

  const channels = rail.filter(
    (item) => item.type === "CHANNEL" && !item.archived,
  );
  const archived = rail.filter(
    (item) => item.type === "CHANNEL" && item.archived,
  );
  const directs = rail.filter((item) => item.type === "DIRECT");
  const peopleOptions = people.filter((person) => person.id !== viewerId);

  return (
    <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-border/80 bg-elevated/25">
      <div className="shrink-0 border-b border-border/80 px-3 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Workspace
        </p>
        <h1
          className="mt-0.5 truncate text-[15px] font-bold tracking-tight text-text-primary"
          id="page-title"
        >
          Messages
        </h1>
        {search ? <div className="mt-2.5">{search}</div> : null}
      </div>
      {error ? <MessagesErrorBanner message={error} onRetry={onRetry} /> : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
        {loading && rail.length === 0 ? (
          <MessagesSkeleton label="Loading conversations" />
        ) : (
          <div className="space-y-3">
            {starredItems.length > 0 ? (
              <RailSection
                icon={Star}
                label="Starred"
                onToggle={() => setStarredOpen((open) => !open)}
                open={starredOpen}
              >
                <ul className="mt-0.5 space-y-px">
                  {starredItems.map((item) => (
                    <li key={item.id}>
                      <RailRow
                        active={item.id === selectedId}
                        canManageGlobalStar={canManageChannels}
                        item={item}
                        onSelect={onSelect}
                        onToggleStar={() => void toggleStar(item)}
                        starred
                      />
                    </li>
                  ))}
                </ul>
              </RailSection>
            ) : (
              <div
                className={`rounded-md px-2 py-2 transition-colors ${
                  starDropActive ? "bg-accent/10 ring-1 ring-accent/25" : ""
                }`}
                onDragLeave={() => setStarDropActive(false)}
                onDragOver={(event) => {
                  event.preventDefault();
                  setStarDropActive(true);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setStarDropActive(false);
                  const id = event.dataTransfer.getData("text/conversation-id");
                  if (id) {
                    starFromDrop(id);
                  }
                }}
              >
                <p className="flex items-center gap-1.5 text-[11px] text-muted/75">
                  <Star aria-hidden className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                  Star or drop channels here for quick access
                </p>
              </div>
            )}

            <RailSection
              icon={Hash}
              label="Channels"
              onToggle={() => setChannelsOpen((open) => !open)}
              open={channelsOpen}
            >
              {channels.length === 0 ? (
                <p className="px-2 py-1 text-[12px] text-muted/80">No channels yet</p>
              ) : (
                <ul className="mt-0.5 space-y-px">
                  {channels.map((item) => (
                    <li key={item.id}>
                      <RailRow
                        active={item.id === selectedId}
                        canManageGlobalStar={canManageChannels}
                        item={item}
                        onSelect={onSelect}
                        onToggleStar={() => void toggleStar(item)}
                        starred={item.starred}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {canManageChannels ? (
                <button
                  className={`${RAIL_ROW} ${RAIL_ROW_IDLE} mt-0.5`}
                  onClick={() => setChannelModalOpen(true)}
                  type="button"
                >
                  <span className="pointer-events-none absolute left-2 top-1/2 flex -translate-y-1/2">
                    <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span>Add channels</span>
                </button>
              ) : null}
              {archived.length > 0 ? (
                <div className="mt-2">
                  <button
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-muted transition-colors hover:bg-hover-fill hover:text-text-primary"
                    onClick={() => setArchivedOpen((open) => !open)}
                    type="button"
                  >
                    <ChevronDown
                      aria-hidden
                      className={`h-3.5 w-3.5 transition-transform ${archivedOpen ? "" : "-rotate-90"}`}
                    />
                    <Lock aria-hidden className="h-3.5 w-3.5" />
                    <span>Archived</span>
                  </button>
                  {archivedOpen ? (
                    <ul className="mt-0.5 space-y-px">
                      {archived.map((item) => (
                        <li key={item.id}>
                          <RailRow
                            active={item.id === selectedId}
                            archived
                            canManageGlobalStar={canManageChannels}
                            item={item}
                            onSelect={onSelect}
                            onToggleStar={() => void toggleStar(item)}
                            starred={item.starred}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </RailSection>

            <RailSection
              action={
                <button
                  aria-label="New direct message"
                  className="rounded p-0.5 text-muted opacity-0 transition-opacity group-hover/section:opacity-100 hover:bg-hover-fill hover:text-text-primary focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  onClick={() => setMessageModalOpen(true)}
                  type="button"
                >
                  <Plus aria-hidden className="h-3.5 w-3.5" />
                </button>
              }
              icon={MessageSquare}
              label="Direct messages"
              onToggle={() => setDirectsOpen((open) => !open)}
              open={directsOpen}
            >
              {directs.length === 0 ? (
                <p className="px-2 py-1 text-[12px] text-muted/80">
                  Start a direct message
                </p>
              ) : (
                <ul className="mt-0.5 space-y-px">
                  {directs.map((item) => (
                    <li key={item.id}>
                      <RailRow
                        active={item.id === selectedId}
                        canManageGlobalStar={canManageChannels}
                        item={item}
                        onSelect={onSelect}
                        onToggleStar={() => void toggleStar(item)}
                        starred={item.starred}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </RailSection>
          </div>
        )}
      </div>

      {channelModalOpen ? (
        <NewChannelModal
          onClose={() => setChannelModalOpen(false)}
          onCreated={(id, item) => {
            onSelect(id, item);
            setChannelModalOpen(false);
          }}
        />
      ) : null}
      {messageModalOpen ? (
        <NewMessageModal
          onClose={() => setMessageModalOpen(false)}
          onOpened={(id, item) => {
            onSelect(id, item);
            setMessageModalOpen(false);
          }}
          people={peopleOptions}
        />
      ) : null}
    </aside>
  );
}

function RailSection({
  action,
  children,
  icon: Icon,
  label,
  onToggle,
  open,
}: {
  action?: ReactNode;
  children: ReactNode;
  icon: LucideIcon;
  label: string;
  onToggle: () => void;
  open: boolean;
}) {
  return (
    <section className="group/section">
      <div className="flex items-center gap-1 pr-1">
        <button
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] font-semibold uppercase tracking-wide text-muted transition-colors duration-150 hover:bg-hover-fill/80 hover:text-text-primary"
          onClick={onToggle}
          type="button"
        >
          <ChevronDown
            aria-hidden
            className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-150 ${open ? "" : "-rotate-90"}`}
          />
          <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
          <span className="truncate">{label}</span>
        </button>
        {action}
      </div>
      {open ? children : null}
    </section>
  );
}

function RailRow({
  active,
  archived = false,
  canManageGlobalStar,
  item,
  onSelect,
  onToggleStar,
  starred,
}: {
  active: boolean;
  archived?: boolean;
  canManageGlobalStar: boolean;
  item: MessagesRailItem;
  onSelect: (conversationId: string, item?: MessagesRailItem) => void;
  onToggleStar: () => void;
  starred: boolean;
}) {
  const isChannel = item.type === "CHANNEL";
  const label = isChannel ? channelDisplayName(item.title) : item.title;

  return (
    <div className="relative">
      <button
        aria-current={active ? "true" : undefined}
        className={`${RAIL_ROW} ${
          active ? RAIL_ROW_ACTIVE : RAIL_ROW_IDLE
        } ${item.unread && !active ? RAIL_ROW_UNREAD : ""}`}
        draggable
        onClick={() => onSelect(item.id, item)}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/conversation-id", item.id);
          event.dataTransfer.effectAllowed = "copy";
        }}
        type="button"
      >
        <span className="pointer-events-none absolute left-2 top-1/2 flex -translate-y-1/2 items-center justify-center">
          {isChannel ? (
            archived ? (
              <Lock aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <Hash aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            )
          ) : (
            <PresenceAvatar pipSize="xs" userId={item.otherUserId ?? ""}>
              <UserAvatar className="h-5 w-5 rounded-full text-[9px] shadow-sm" name={label} size={20} userId={item.otherUserId ?? ""} />
            </PresenceAvatar>
          )}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {isChannel ? label : label}
        </span>
        {item.unread ? (
          <span
            aria-hidden
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
          />
        ) : null}
        {item.mentioned ? (
          <span
            className="shrink-0 rounded bg-accent/20 px-1 py-px text-[10px] font-semibold text-accent"
            title="Mention"
          >
            @
          </span>
        ) : null}
      </button>
      <button
        aria-label={
          canManageGlobalStar && isChannel
            ? starred
              ? "Remove channel from everyone's default starred list"
              : "Star channel for everyone by default"
            : starred
              ? "Unstar conversation"
              : "Star conversation"
        }
        aria-pressed={starred}
        className={`absolute top-1/2 right-1 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded transition-all duration-150 ${
          starred
            ? "text-amber-400 opacity-100"
            : "text-muted opacity-0 hover:bg-hover-fill hover:text-text-primary group-hover/rail:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        }`}
        onClick={(event) => {
          event.stopPropagation();
          onToggleStar();
        }}
        type="button"
      >
        <Star
          aria-hidden
          className="h-3.5 w-3.5"
          fill={starred ? "currentColor" : "none"}
          strokeWidth={1.75}
        />
      </button>
    </div>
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
          topic: String(formData.get("topic") ?? "").trim() || null,
          starred: false,
          defaultStarred: false,
          otherUserId: null,
        });
      }
      return result;
    },
    emptyState,
  );

  return (
    <MessagesModal
      onClose={onClose}
      subtitle="All active team members automatically join company channels"
      title="New channel"
    >
      <form action={action} className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="new-channel-name">
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="new-channel-description">
            Channel description
          </label>
          <textarea
            className={fieldClass}
            id="new-channel-description"
            maxLength={500}
            name="topic"
            placeholder="What this channel is for"
            rows={3}
          />
        </div>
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
        topic: null,
        archived: false,
        unread: false,
        mentioned: false,
        starred: false,
        defaultStarred: false,
        otherUserId: person.id,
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
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-hover-fill disabled:opacity-55"
                disabled={pendingId !== null}
                onClick={() => {
                  void openDirect(person);
                }}
                role="option"
                type="button"
              >
                <PresenceAvatar pipSize="sm" userId={person.id}>
                  <UserAvatar className="h-7 w-7 rounded text-[10px]" name={person.name} size={28} userId={person.id} />
                </PresenceAvatar>
                <span className="min-w-0">
                  <span className="block truncate">
                    {person.name} · {person.employeeId}
                  </span>
                  <PresenceLabel
                    className="block text-[11px] text-muted"
                    userId={person.id}
                  />
                </span>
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
            className="rounded-lg p-1 text-muted transition-colors hover:bg-hover-fill hover:text-text-primary"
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





