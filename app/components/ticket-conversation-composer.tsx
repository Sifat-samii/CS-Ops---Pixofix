"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  LockKeyhole,
  Mail,
  Paperclip,
  Plus,
  Send,
  X,
} from "lucide-react";

import {
  addInternalNoteAction,
  changeStatusAction,
  replyToTicketAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { MAX_CONVERSATION_CC, normalizeConversationCc } from "../../lib/tickets/domain/conversation-cc";
import { type TicketStatus } from "../../lib/tickets/domain/status";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import { conversationSubmit } from "../../lib/tickets/domain/submit-as";
import {
  renderTemplate,
  type TemplateMergeContext,
} from "../../lib/tickets/domain/template-merge";
import { PendingButton } from "./pending-button";
import { readTicketReplyDraft, writeTicketReplyDraft } from "./ticket-reply-draft";
import { TicketReplySignature } from "./ticket-reply-signature";
import { TicketWorkspaceFooterPortal } from "./ticket-workspace-footer";
import {
  MessagesFormatToolbar,
  runTextareaFormat,
} from "./messages-rich-textarea";

const initialState: TicketActionState = {};

function ComposerModeSelect({
  canWork,
  mode,
  onModeChange,
}: {
  canWork: boolean;
  mode: "reply" | "note";
  onModeChange: (mode: "reply" | "note") => void;
}) {
  if (!canWork) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-warning">
        <LockKeyhole aria-hidden size={14} />
        Internal note
      </span>
    );
  }
  return (
    <label className="inline-flex min-w-0 items-center gap-1.5">
      {mode === "note" ? (
        <LockKeyhole aria-hidden className="text-warning" size={14} />
      ) : (
        <Mail aria-hidden className="text-accent" size={15} />
      )}
      <select
        aria-label="Public reply or Internal note"
        className="ui-field min-h-8 bg-transparent px-2 py-1 text-sm font-semibold"
        onChange={(event) =>
          onModeChange(event.target.value === "note" ? "note" : "reply")
        }
        value={mode}
      >
        <option value="reply">Public reply</option>
        <option value="note">Internal note</option>
      </select>
    </label>
  );
}

const COMPOSER_BODY_ID = "ticket-composer-body";

function ComposerCollapseButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      aria-controls={COMPOSER_BODY_ID}
      aria-expanded={!collapsed}
      aria-label={collapsed ? "Expand reply" : "Minimize reply"}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-hover-fill hover:text-text-primary"
      onClick={onToggle}
      type="button"
    >
      {collapsed ? (
        <ChevronUp aria-hidden size={16} />
      ) : (
        <ChevronDown aria-hidden size={16} />
      )}
    </button>
  );
}

function ComposerAttachRow({
  resetKey = 0,
  trailing,
}: {
  resetKey?: number;
  trailing: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-border/80 px-3 py-1">
      <div className="min-w-0 flex-1">
        <ComposerFileInput key={resetKey} />
      </div>
      <div className="shrink-0">{trailing}</div>
    </div>
  );
}

function AddressChip({
  address,
  onRemove,
}: {
  address: string;
  onRemove?: () => void;
}) {
  return (
    <span
      className="inline-flex max-w-44 items-center gap-0.5 rounded-full bg-hover-fill px-1.5 py-px text-[11px] font-medium text-text-primary"
      title={address}
    >
      <span className="truncate">{address}</span>
      {onRemove ? (
        <button
          aria-label={`Remove ${address} from CC`}
          className="rounded-full text-muted hover:text-text-primary"
          onClick={onRemove}
          type="button"
        >
          <X aria-hidden size={10} />
        </button>
      ) : null}
    </span>
  );
}

function ComposerFileInput() {
  const [names, setNames] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <input
        aria-hidden
        className="sr-only"
        multiple
        name="files"
        onChange={(event) => {
          const files = event.target.files;
          setNames(files ? [...files].map((file) => file.name) : []);
        }}
        ref={inputRef}
        tabIndex={-1}
        type="file"
      />
      <button
        aria-label="Attach files"
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-hover-fill/70 px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:bg-hover-fill"
        onClick={() => inputRef.current?.click()}
        type="button"
      >
        <Paperclip aria-hidden size={14} />
        Attach files
      </button>
      {names.length === 0 ? (
        <span className="text-xs text-muted">No files attached</span>
      ) : (
        <ul className="flex min-w-0 flex-wrap gap-1">
          {names.map((name) => (
            <li
              className="max-w-40 truncate rounded-md bg-hover-fill px-1.5 py-0.5 text-xs text-text-primary"
              key={name}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ApplyMacroSelect({
  draft,
  mergeContext,
  onDraftChange,
  templates,
}: {
  draft: string;
  mergeContext?: TemplateMergeContext;
  onDraftChange: (value: string) => void;
  templates: Array<{ id: string; title: string; body: string }>;
}) {
  if (templates.length === 0) {
    return (
      <p className="text-xs text-muted">No reply templates for this mailbox.</p>
    );
  }
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs text-muted">
      Apply macro
      <select
        aria-label="Apply macro"
        className="ui-field min-h-8 max-w-56 px-2 py-1 text-xs font-medium text-text-primary"
        defaultValue=""
        onChange={(event) => {
          const template = templates.find((entry) => entry.id === event.target.value);
          event.target.value = "";
          if (!template) {
            return;
          }
          const body = mergeContext
            ? renderTemplate(template.body, mergeContext)
            : template.body;
          onDraftChange(draft ? `${draft}\n${body}` : body);
        }}
      >
        <option value="">Insert a template…</option>
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.title}
          </option>
        ))}
      </select>
    </label>
  );
}

function SubmitAsControls({
  currentStatus,
  hasDraft = false,
  onSelectedStatusChange,
  selectedStatus,
  ticketId,
}: {
  currentStatus: TicketStatus;
  hasDraft?: boolean;
  onSelectedStatusChange: (status: TicketStatus) => void;
  selectedStatus: TicketStatus;
  ticketId: string;
}) {
  const [state, action] = useActionState(changeStatusAction, initialState);
  const submit = conversationSubmit(currentStatus, selectedStatus);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <form action={action} className="flex min-w-0 flex-wrap items-center gap-2">
        <input name="ticketId" type="hidden" value={ticketId} />
        <label className="flex min-w-0 items-center gap-2 text-xs text-muted">
          Submit as
          <select
            aria-label="Submit as"
            className="ui-field min-h-8 px-2 py-1 text-xs font-medium text-text-primary"
            name="toStatus"
            onChange={(event) =>
              onSelectedStatusChange(event.target.value as TicketStatus)
            }
            value={selectedStatus}
          >
            {submit.options.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
        </label>
        {hasDraft ? null : (
          <PendingButton
            className="ui-btn min-h-9 px-4"
            disabled={!submit.canSubmitAs}
            pendingLabel="Submitting…"
            title={
              submit.canSubmitAs
                ? "Change status only"
                : "Pick a different status to change it"
            }
          >
            Submit
          </PendingButton>
        )}
      </form>
      <ActionError message={state.error} />
    </div>
  );
}

function ConversationCcEditor({
  collapsed,
  customerEmail,
  initialCc,
  mailboxAddress,
  onToggleCollapsed,
}: {
  collapsed: boolean;
  customerEmail: string;
  initialCc: string[];
  mailboxAddress: string;
  onToggleCollapsed: () => void;
}) {
  const [cc, setCc] = useState(initialCc);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding) {
      addInputRef.current?.focus();
    }
  }, [adding]);

  const add = () => {
    try {
      setCc(
        normalizeConversationCc({
          addresses: [...cc, draft],
          mailboxAddress,
          customerEmail,
        }),
      );
      setDraft("");
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add CC");
    }
  };

  return (
    <div className="border-b border-border px-3 py-1">
      <div className="flex min-w-0 items-start gap-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-5">
          <span className="shrink-0 font-medium text-muted">To</span>
        <span className="min-w-0 max-w-44 truncate font-medium" title={customerEmail}>
          {customerEmail}
        </span>
        <span aria-hidden className="shrink-0 text-muted/50">
          ·
        </span>
        <span className="shrink-0 font-medium text-muted">From</span>
        <span className="min-w-0 max-w-44 truncate font-medium" title={mailboxAddress}>
          {mailboxAddress}
        </span>
        <span aria-hidden className="shrink-0 text-muted/50">
          ·
        </span>
        <span className="shrink-0 font-medium text-muted">Cc</span>
        {cc.map((address) => (
          <span className="min-w-0" key={address}>
            <input name="cc" type="hidden" value={address} />
            <AddressChip
              address={address}
              onRemove={() => {
                setCc(cc.filter((item) => item !== address));
                setError(null);
              }}
            />
          </span>
        ))}
        {cc.length < MAX_CONVERSATION_CC && !adding && !collapsed ? (
          <button
            aria-expanded={false}
            aria-label="Add CC"
            className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent hover:underline"
            onClick={() => {
              setAdding(true);
              setError(null);
            }}
            type="button"
          >
            <Plus aria-hidden size={11} />
            Add CC
          </button>
        ) : null}
        </div>
        <ComposerCollapseButton
          collapsed={collapsed}
          onToggle={() => {
            if (!collapsed) {
              setAdding(false);
              setDraft("");
              setError(null);
            }
            onToggleCollapsed();
          }}
        />
      </div>
      {adding && !collapsed && cc.length < MAX_CONVERSATION_CC ? (
        <div className="mt-1 flex min-w-0 items-center gap-1.5">
          <input
            aria-label="New CC address"
            className="ui-field min-h-7 min-w-0 flex-1 px-2 py-0.5 text-xs"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                setAdding(false);
                setDraft("");
                setError(null);
              }
            }}
            placeholder="Add another email…"
            ref={addInputRef}
            value={draft}
          />
          <button
            className="shrink-0 text-xs font-semibold text-accent hover:underline"
            onClick={add}
            type="button"
          >
            Add
          </button>
          <button
            className="shrink-0 text-xs text-muted hover:text-text-primary"
            onClick={() => {
              setAdding(false);
              setDraft("");
              setError(null);
            }}
            type="button"
          >
            Cancel
          </button>
        </div>
      ) : null}
      {error ? <p className="mt-0.5 text-xs text-danger">{error}</p> : null}
    </div>
  );
}

function ReplyForm({
  actorDesignation,
  actorName,
  collapsed,
  currentStatus,
  customerEmail,
  draft,
  initialCc,
  mailboxAddress,
  mergeContext,
  modeControl,
  onDraftChange,
  onSelectedStatusChange,
  onToggleCollapsed,
  outboundEmailEnabled,
  replyBlocked = false,
  selectedStatus,
  suggestedReply,
  templates = [],
  ticketId,
}: {
  actorDesignation: string;
  actorName: string;
  collapsed: boolean;
  currentStatus: TicketStatus;
  customerEmail: string;
  draft: string;
  initialCc: string[];
  mailboxAddress: string;
  mergeContext?: TemplateMergeContext;
  modeControl: ReactNode;
  onDraftChange: (value: string) => void;
  onSelectedStatusChange: (status: TicketStatus) => void;
  onToggleCollapsed: () => void;
  outboundEmailEnabled: boolean;
  replyBlocked?: boolean;
  selectedStatus: TicketStatus;
  suggestedReply?: string | null;
  templates?: Array<{ id: string; title: string; body: string }>;
  ticketId: string;
}) {
  const [resetKey, setResetKey] = useState(0);
  const [state, action, isPending] = useActionState(
    async (previous: TicketActionState, formData: FormData) => {
      const result = await replyToTicketAction(previous, formData);
      if (result.ok) {
        onDraftChange("");
        setResetKey((current) => current + 1);
      }
      return result;
    },
    initialState,
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const formId = "ticket-reply-form";
  const afterStatus = conversationSubmit(currentStatus, selectedStatus).afterStatus;
  const sendLabel = `${outboundEmailEnabled ? "Send reply" : "Save reply (not sent)"}${
    afterStatus ? ` as ${statusLabel(afterStatus)}` : ""
  }`;
  return (
    <>
    <form action={action} id={formId}>
      <input name="ticketId" type="hidden" value={ticketId} />
      {afterStatus ? (
        <input name="afterStatus" type="hidden" value={afterStatus} />
      ) : null}
      {outboundEmailEnabled ? null : (
        <p
          className="flex items-center gap-1.5 border-b border-warning/30 bg-warning/[0.08] px-3 py-1 text-[11px] font-medium leading-4 text-warning"
          role="note"
        >
          <LockKeyhole aria-hidden size={12} />
          Outbound email is off. Replies are saved to this thread as Not sent and the client does not receive them.
        </p>
      )}
      <ConversationCcEditor
        collapsed={collapsed}
        customerEmail={customerEmail}
        initialCc={initialCc}
        mailboxAddress={mailboxAddress}
        onToggleCollapsed={onToggleCollapsed}
      />
      <div hidden={collapsed} id={COMPOSER_BODY_ID} inert={collapsed}>
      <ComposerAttachRow resetKey={resetKey} trailing={modeControl} />
      <div className="px-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MessagesFormatToolbar
            disabled={replyBlocked}
            onFormat={(kind) =>
              runTextareaFormat(
                kind,
                draft,
                (value) => onDraftChange(value),
                textareaRef,
                replyBlocked,
              )
            }
          />
          {suggestedReply ? (
            <button
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              onClick={() => {
                onDraftChange(
                  draft ? `${draft}\n${suggestedReply}` : suggestedReply,
                );
              }}
              type="button"
            >
              <Bot aria-hidden size={13} />
              Insert AI suggestion
            </button>
          ) : null}
        </div>
        <textarea
          aria-label="Reply message"
          className="min-h-20 w-full resize-none bg-transparent text-sm leading-5 outline-none placeholder:text-muted/70 disabled:opacity-55"
          disabled={replyBlocked}
          name="textBody"
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              (event.ctrlKey || event.metaKey) &&
              (event.key === "Enter" || event.key === "NumpadEnter")
            ) {
              event.preventDefault();
              if (!isPending && draft.trim()) {
                event.currentTarget.form?.requestSubmit();
              }
            }
          }}
          placeholder="Write a clear, helpful response to the customer…"
          readOnly={isPending}
          ref={textareaRef}
          required
          value={draft}
        />
        <TicketReplySignature
          compact
          designation={actorDesignation}
          mailboxAddress={mailboxAddress}
          name={actorName}
        />
      </div>
      </div>
    </form>
      {collapsed ? null : (
      <TicketWorkspaceFooterPortal>
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <ApplyMacroSelect
            draft={draft}
            mergeContext={mergeContext}
            onDraftChange={onDraftChange}
            templates={templates}
          />
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
            <SubmitAsControls
              currentStatus={currentStatus}
              hasDraft={Boolean(draft.trim())}
              onSelectedStatusChange={onSelectedStatusChange}
              selectedStatus={selectedStatus}
              ticketId={ticketId}
            />
            <PendingButton
              className="ui-btn ui-btn-primary min-h-9 px-4 shadow-sm"
              disabled={replyBlocked || !draft.trim()}
              form={formId}
              pending={isPending}
              pendingLabel={outboundEmailEnabled ? "Sending…" : "Saving…"}
              title={
                replyBlocked
                  ? "Another person is drafting a reply on this ticket."
                  : !draft.trim()
                    ? "Write a reply first"
                    : `${sendLabel} (Ctrl+Enter)`
              }
            >
              <Send aria-hidden size={14} />
              {sendLabel}
            </PendingButton>
          </div>
          <ActionError message={state.error} />
          <ActionNotice message={state.error ? undefined : state.notice} />
        </div>
      </TicketWorkspaceFooterPortal>
      )}
    </>
  );
}

export function TicketConversationSection({
  actorDesignation,
  actorName,
  canWork = true,
  customerEmail,
  initialCc,
  mailboxAddress,
  mergeContext,
  onDraftActivity,
  outboundEmailEnabled = false,
  replyBlocked = false,
  suggestedReply,
  templates,
  ticketId,
  ticketStatus,
}: {
  actorDesignation: string;
  actorName: string;
  canWork?: boolean;
  customerEmail: string;
  initialCc: string[];
  mailboxAddress: string;
  mergeContext?: TemplateMergeContext;
  onDraftActivity?: (draft: string) => void;
  outboundEmailEnabled?: boolean;
  replyBlocked?: boolean;
  suggestedReply: string | null;
  templates: Array<{ id: string; title: string; body: string }>;
  ticketId: string;
  ticketStatus: TicketStatus;
}) {
  const [draft, setDraft] = useState("");
  useEffect(() => {
    const saved = readTicketReplyDraft(ticketId);
    if (saved) {
      // Restore after hydration so server HTML matches the first client render.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
      setDraft(saved);
    }
  }, [ticketId]);
  const [collapsed, setCollapsed] = useState(false);
  const [mode, setMode] = useState<"reply" | "note">(canWork ? "reply" : "note");
  const [selectedStatus, setSelectedStatus] = useState(ticketStatus);
  const [seenStatus, setSeenStatus] = useState(ticketStatus);
  if (ticketStatus !== seenStatus) {
    setSeenStatus(ticketStatus);
    setSelectedStatus(ticketStatus);
  }
  const effectiveMode = canWork ? mode : "note";
  const updateDraft = (value: string) => {
    setDraft(value);
    writeTicketReplyDraft(ticketId, value);
    onDraftActivity?.(value);
  };
  const modeControl = (
    <div className="flex flex-col items-end gap-0.5">
      <ComposerModeSelect
        canWork={canWork}
        mode={effectiveMode}
        onModeChange={setMode}
      />
      {!canWork ? (
        <span className="max-w-56 text-right text-[11px] leading-4 text-muted">
          You can add notes. Public reply stays with the assignee.
        </span>
      ) : null}
    </div>
  );

  return (
    <div
      className={
        effectiveMode === "note" ? "bg-warning/[0.08]" : "bg-surface"
      }
    >
      {effectiveMode === "reply" ? (
        <ReplyForm
          actorDesignation={actorDesignation}
          actorName={actorName}
          collapsed={collapsed}
          currentStatus={ticketStatus}
          customerEmail={customerEmail}
          draft={draft}
          initialCc={initialCc}
          mailboxAddress={mailboxAddress}
          mergeContext={mergeContext}
          modeControl={modeControl}
          onDraftChange={updateDraft}
          onSelectedStatusChange={setSelectedStatus}
          onToggleCollapsed={() => setCollapsed((current) => !current)}
          outboundEmailEnabled={outboundEmailEnabled}
          replyBlocked={replyBlocked}
          selectedStatus={selectedStatus}
          suggestedReply={suggestedReply}
          templates={templates}
          ticketId={ticketId}
        />
      ) : (
        <InternalNoteForm
          canChangeStatus={canWork}
          collapsed={collapsed}
          currentStatus={ticketStatus}
          modeControl={modeControl}
          onSelectedStatusChange={setSelectedStatus}
          onToggleCollapsed={() => setCollapsed((current) => !current)}
          selectedStatus={selectedStatus}
          ticketId={ticketId}
        />
      )}
    </div>
  );
}

function InternalNoteForm({
  canChangeStatus = true,
  collapsed,
  currentStatus,
  modeControl,
  onSelectedStatusChange,
  onToggleCollapsed,
  selectedStatus,
  ticketId,
}: {
  canChangeStatus?: boolean;
  collapsed: boolean;
  currentStatus: TicketStatus;
  modeControl?: ReactNode;
  onSelectedStatusChange: (status: TicketStatus) => void;
  onToggleCollapsed: () => void;
  selectedStatus: TicketStatus;
  ticketId: string;
}) {
  const [body, setBody] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [state, action, isPending] = useActionState(
    async (previous: TicketActionState, formData: FormData) => {
      const result = await addInternalNoteAction(previous, formData);
      if (result.ok) {
        setBody("");
        setResetKey((current) => current + 1);
      }
      return result;
    },
    initialState,
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const formId = "ticket-note-form";
  const afterStatus = conversationSubmit(currentStatus, selectedStatus).afterStatus;
  return (
    <>
    <form action={action} id={formId}>
      <input name="ticketId" type="hidden" value={ticketId} />
      {afterStatus ? (
        <input name="afterStatus" type="hidden" value={afterStatus} />
      ) : null}
      <div className="flex items-center justify-end gap-1 border-b border-border px-3 py-1">
        <p className="mr-auto text-xs font-medium text-muted">Internal note</p>
        <ComposerCollapseButton
          collapsed={collapsed}
          onToggle={onToggleCollapsed}
        />
      </div>
      <div hidden={collapsed} id={COMPOSER_BODY_ID} inert={collapsed}>
      {modeControl ? (
        <ComposerAttachRow resetKey={resetKey} trailing={modeControl} />
      ) : (
        <div className="border-b border-border/80 px-4 py-1.5">
          <ComposerFileInput key={resetKey} />
        </div>
      )}
      <div className="space-y-3 px-4 pt-1.5">
        <MessagesFormatToolbar
          onFormat={(kind) =>
            runTextareaFormat(kind, body, (value) => setBody(value), textareaRef)
          }
        />
        <textarea
          aria-label="Internal note"
          className="ui-field min-h-20 w-full border-warning/25 bg-warning/[0.06] px-3 py-2 text-sm disabled:opacity-55"
          name="body"
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (
              (event.ctrlKey || event.metaKey) &&
              (event.key === "Enter" || event.key === "NumpadEnter")
            ) {
              event.preventDefault();
              if (!isPending && body.trim()) {
                event.currentTarget.form?.requestSubmit();
              }
            }
          }}
          placeholder="Add an internal note. This is not sent to the customer."
          readOnly={isPending}
          ref={textareaRef}
          required
          value={body}
        />
      </div>
      </div>
    </form>
      {collapsed ? null : (
      <TicketWorkspaceFooterPortal>
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted">Notes stay on the ticket and are never emailed.</p>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
            {canChangeStatus ? (
              <SubmitAsControls
                currentStatus={currentStatus}
                hasDraft={Boolean(body.trim())}
                onSelectedStatusChange={onSelectedStatusChange}
                selectedStatus={selectedStatus}
                ticketId={ticketId}
              />
            ) : null}
            <PendingButton
              disabled={!body.trim()}
              form={formId}
              pending={isPending}
              pendingLabel="Saving…"
            >
              {afterStatus ? `Add note as ${statusLabel(afterStatus)}` : "Add note"}
            </PendingButton>
          </div>
          <ActionError message={state.error} />
        </div>
      </TicketWorkspaceFooterPortal>
      )}
    </>
  );
}

function ActionNotice({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p aria-live="polite" className="w-full text-xs text-muted" role="status">
      {message}
    </p>
  );
}

function ActionError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p aria-live="polite" className="w-full text-sm text-danger" role="alert">
      {message}
    </p>
  );
}
