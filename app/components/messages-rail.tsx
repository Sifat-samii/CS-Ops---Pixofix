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
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  createChannelAction,
  openDirectMessageAction,
  type MessageActionState,
} from "../(protected)/messages/actions";
import { normalizeChannelName } from "../../lib/messages/domain";
import { avatarColor, personInitials } from "../../lib/team/server/presenters";
import { FormError } from "./form-error";
import { MessagesErrorBanner, MessagesSkeleton } from "./messages-timeline";
import { PendingButton } from "./pending-button";

const emptyState: MessageActionState = {};
const STARRED_STORAGE_KEY = "tuuo-messages-starred-v1";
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

function readStarredIds(): string[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STARRED_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

const starredStoreListeners = new Set<() => void>();

function subscribeStarredStore(onStoreChange: () => void) {
  starredStoreListeners.add(onStoreChange);
  return () => {
    starredStoreListeners.delete(onStoreChange);
  };
}

function notifyStarredStore() {
  starredStoreListeners.forEach((listener) => listener());
}

function readStarredSnapshot(): string {
  return JSON.stringify(readStarredIds());
}

function getServerStarredSnapshot(): string {
  return "[]";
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
  people: MessagesRailPerson[];
  rail: MessagesRailItem[];
  search?: ReactNode;
  selectedId?: string;
  viewerId: string;
}) {
  const starredIdsJson = useSyncExternalStore(
    subscribeStarredStore,
    readStarredSnapshot,
    getServerStarredSnapshot,
  );
  const starredIds = useMemo(
    () => JSON.parse(starredIdsJson) as string[],
    [starredIdsJson],
  );
  const [starredOpen, setStarredOpen] = useState(true);
  const [channelsOpen, setChannelsOpen] = useState(true);
  const [directsOpen, setDirectsOpen] = useState(true);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [starDropActive, setStarDropActive] = useState(false);

  const persistStarred = useCallback((ids: string[]) => {
    window.localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(ids));
    notifyStarredStore();
  }, []);

  const toggleStar = useCallback(
    (conversationId: string) => {
      persistStarred(
        starredIds.includes(conversationId)
          ? starredIds.filter((id) => id !== conversationId)
          : [...starredIds, conversationId],
      );
    },
    [persistStarred, starredIds],
  );

  const starFromDrop = useCallback(
    (conversationId: string) => {
      if (!starredIds.includes(conversationId)) {
        persistStarred([...starredIds, conversationId]);
      }
    },
    [persistStarred, starredIds],
  );

  const railById = useMemo(
    () => new Map(rail.map((item) => [item.id, item])),
    [rail],
  );
  const starredItems = starredIds
    .map((id) => railById.get(id))
    .filter((item): item is MessagesRailItem => item != null);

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
                        item={item}
                        onSelect={onSelect}
                        onToggleStar={() => toggleStar(item.id)}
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
                        item={item}
                        onSelect={onSelect}
                        onToggleStar={() => toggleStar(item.id)}
                        starred={starredIds.includes(item.id)}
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
                            item={item}
                            onSelect={onSelect}
                            onToggleStar={() => toggleStar(item.id)}
                            starred={starredIds.includes(item.id)}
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
                        item={item}
                        onSelect={onSelect}
                        onToggleStar={() => toggleStar(item.id)}
                        starred={starredIds.includes(item.id)}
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
          people={peopleOptions}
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
  item,
  onSelect,
  onToggleStar,
  starred,
}: {
  active: boolean;
  archived?: boolean;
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
            <span
              aria-hidden
              className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold text-white shadow-sm"
              style={{ background: avatarColor(label) }}
            >
              {personInitials(label)}
            </span>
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
        aria-label={starred ? "Unstar conversation" : "Star conversation"}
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
  people,
}: {
  onClose: () => void;
  onCreated: (conversationId: string, item?: MessagesRailItem) => void;
  people: MessagesRailPerson[];
}) {
  const [membershipMode, setMembershipMode] = useState<"all" | "selective">("all");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [state, action] = useActionState(
    async (previous: MessageActionState, formData: FormData) => {
      formData.set("addAllMembers", membershipMode === "all" ? "true" : "false");
      formData.delete("memberIds");
      if (membershipMode === "selective") {
        for (const userId of selectedMemberIds) {
          formData.append("memberIds", userId);
        }
      }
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

  function toggleMember(userId: string) {
    setSelectedMemberIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  }

  return (
    <MessagesModal
      onClose={onClose}
      subtitle="Create a channel and choose who joins"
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
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Members</legend>
          <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover-fill">
            <input
              checked={membershipMode === "all"}
              name="membership-mode"
              onChange={() => setMembershipMode("all")}
              type="radio"
            />
            <span className="text-sm">Add all active members</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover-fill">
            <input
              checked={membershipMode === "selective"}
              name="membership-mode"
              onChange={() => setMembershipMode("selective")}
              type="radio"
            />
            <span className="text-sm">Choose members</span>
          </label>
        </fieldset>
        {membershipMode === "selective" ? (
          <div className="rounded-md border border-border p-2">
            <p className="mb-2 text-xs text-muted">
              You are added automatically. Pick at least one other person, or leave empty
              for a solo channel.
            </p>
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {people.map((person) => (
                <li key={person.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover-fill">
                    <input
                      checked={selectedMemberIds.includes(person.id)}
                      onChange={() => toggleMember(person.id)}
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
          </div>
        ) : null}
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
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-hover-fill disabled:opacity-55"
                disabled={pendingId !== null}
                onClick={() => {
                  void openDirect(person);
                }}
                role="option"
                type="button"
              >
                <span
                  aria-hidden
                  className="grid h-7 w-7 shrink-0 place-items-center rounded text-[10px] font-semibold text-white"
                  style={{ background: avatarColor(person.name) }}
                >
                  {personInitials(person.name)}
                </span>
                <span>
                  {person.name} · {person.employeeId}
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
