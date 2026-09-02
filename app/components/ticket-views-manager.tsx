"use client";

import { ChevronDown } from "lucide-react";
import { useActionState, useMemo, useState, type KeyboardEvent } from "react";

import {
  createTicketViewAction,
  deleteTicketViewAction,
  reorderTicketViewsAction,
  updateTicketViewAction,
  type TicketViewActionState,
} from "../(protected)/tickets/view-actions";
import {
  TICKET_CATEGORIES,
  type TicketCategory,
} from "../../lib/tickets/domain/category";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";
import {
  TICKET_PRIORITIES,
  priorityLabel,
  type TicketPriority,
} from "../../lib/tickets/domain/priority";
import { TICKET_STATUSES, type TicketStatus } from "../../lib/tickets/domain/status";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import { parseTicketTags } from "../../lib/tickets/domain/tags";
import {
  TICKET_VIEW_SORT_OPTIONS,
  slugFromViewName,
  type TicketViewAssignmentScope,
  type TicketViewConditions,
} from "../../lib/tickets/domain/views";
import type { TicketViewWithCount } from "../../lib/tickets/server/view-service";
import { PendingButton } from "./pending-button";
import { reconcileCustomViewOrder } from "./ticket-views-manager-order";

const emptyState: TicketViewActionState = {};
const MANAGER_LIST_KEY = "tuuo-ticket-views-manager-list";

type ViewAgentOption = { id: string; name: string; employeeId: string };
type MailboxOption = { id: string; address: string };
type ManagerList = "system" | "custom";

function readOpenList(): ManagerList | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const value = window.sessionStorage.getItem(MANAGER_LIST_KEY);
    if (value === "system" || value === "custom") {
      return value;
    }
  } catch {
    // private mode
  }
  return null;
}

function writeOpenList(value: ManagerList | null) {
  try {
    if (value) {
      window.sessionStorage.setItem(MANAGER_LIST_KEY, value);
    } else {
      window.sessionStorage.removeItem(MANAGER_LIST_KEY);
    }
  } catch {
    // private mode
  }
}

export function TicketViewsManager({
  agents,
  mailboxes,
  views,
}: {
  agents: ViewAgentOption[];
  mailboxes: MailboxOption[];
  views: TicketViewWithCount[];
}) {
  const customIds = useMemo(
    () => views.filter((view) => view.kind === "CUSTOM").map((view) => view.id),
    [views],
  );
  const [manualOrder, setManualOrder] = useState<string[]>(customIds);
  const [openViewId, setOpenViewId] = useState<string | null>(null);
  const [openList, setOpenList] = useState<ManagerList | null>(readOpenList);
  const order = useMemo(
    () =>
      reconcileCustomViewOrder({
        currentOrder: manualOrder,
        serverIds: customIds,
      }),
    [customIds, manualOrder],
  );

  const orderedCustomViews = useMemo(() => {
    const byId = new Map(
      views.filter((view) => view.kind === "CUSTOM").map((view) => [view.id, view]),
    );
    return order.map((id) => byId.get(id)).filter(Boolean) as TicketViewWithCount[];
  }, [order, views]);
  const systemViews = views.filter(
    (view) => view.kind === "SYSTEM" && view.railGroup !== "NOISE",
  );

  const [reorderState, reorderAction] = useActionState(
    async (previous: TicketViewActionState, formData: FormData) => {
      formData.set("idsInOrder", JSON.stringify(order));
      return reorderTicketViewsAction(previous, formData);
    },
    emptyState,
  );

  function toggleList(next: ManagerList) {
    setOpenList((current) => {
      const value = current === next ? null : next;
      writeOpenList(value);
      return value;
    });
  }

  return (
    <section className="flex h-full min-h-0 flex-col" id="ticket-views-manager-form">
      <CreateViewForm agents={agents} mailboxes={mailboxes} />

      {openList === "system" && systemViews.length > 0 ? (
        <div
          className="max-h-[min(18rem,42%)] space-y-2 overflow-y-auto overscroll-contain border-t border-border p-3"
          id="ticket-views-manager-system"
        >
          <p className="text-xs text-muted">Read-only. These views live in the left rail.</p>
          <ul className="grid gap-2">
            {systemViews.map((view) => (
              <li className="rounded-lg border border-border bg-background/35 px-3 py-2" key={view.id}>
                <p className="text-sm font-medium">{view.name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {view.description || "System ticket view"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {openList === "custom" ? (
        <div
          className="max-h-[min(22rem,48%)] space-y-2 overflow-y-auto overscroll-contain border-t border-border p-3"
          id="ticket-views-manager-custom"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Custom views</h3>
            {orderedCustomViews.length > 1 ? (
              <form action={reorderAction}>
                <PendingButton className="ui-btn h-8 px-2.5 text-xs" pendingLabel="Saving order…">
                  Save order
                </PendingButton>
              </form>
            ) : null}
          </div>
          {orderedCustomViews.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted">
              No custom views yet. Create one above.
            </div>
          ) : (
            orderedCustomViews.map((view, index) => {
              const open = openViewId === view.id;
              return (
                <section
                  aria-label={view.name}
                  className="rounded-lg border border-border"
                  key={view.id}
                  role="group"
                >
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button
                      aria-expanded={open}
                      className="min-w-0 flex-1 truncate text-left text-sm font-semibold"
                      onClick={() => setOpenViewId(open ? null : view.id)}
                      type="button"
                    >
                      {view.name}
                    </button>
                    <span className="shrink-0 text-xs text-muted">{view.baseCount}</span>
                    <button
                      className="ui-btn h-8 px-2.5 text-xs"
                      disabled={index === 0}
                      onClick={() =>
                        setManualOrder((current) =>
                          move(
                            reconcileCustomViewOrder({
                              currentOrder: current,
                              serverIds: customIds,
                            }),
                            index,
                            index - 1,
                          ),
                        )
                      }
                      type="button"
                    >
                      Move up
                    </button>
                    <button
                      className="ui-btn h-8 px-2.5 text-xs"
                      disabled={index === orderedCustomViews.length - 1}
                      onClick={() =>
                        setManualOrder((current) =>
                          move(
                            reconcileCustomViewOrder({
                              currentOrder: current,
                              serverIds: customIds,
                            }),
                            index,
                            index + 1,
                          ),
                        )
                      }
                      type="button"
                    >
                      Move down
                    </button>
                  </div>
                  {open ? (
                    <div className="border-t border-border p-3">
                      <EditViewForm agents={agents} mailboxes={mailboxes} view={view} />
                    </div>
                  ) : null}
                </section>
              );
            })
          )}
          <p aria-live="polite" className="min-h-4 text-xs">
            {reorderState.error ? (
              <span className="text-danger">{reorderState.error}</span>
            ) : reorderState.success ? (
              <span className="text-success">{reorderState.success}</span>
            ) : null}
          </p>
        </div>
      ) : null}

      <div
        aria-label="Saved views"
        className="grid shrink-0 grid-cols-2 border-t border-border"
        role="group"
      >
        <button
          aria-controls="ticket-views-manager-system"
          aria-expanded={openList === "system"}
          aria-label="System views"
          className={`flex h-10 items-center justify-center gap-1.5 px-2 text-sm ${
            openList === "system"
              ? "bg-accent/10 font-semibold text-text-primary"
              : "text-muted hover:bg-hover-fill hover:text-text-primary"
          }`}
          onClick={() => toggleList("system")}
          type="button"
        >
          System views
          <ChevronDown
            aria-hidden
            className={openList === "system" ? "rotate-180" : undefined}
            size={14}
          />
        </button>
        <button
          aria-controls="ticket-views-manager-custom"
          aria-expanded={openList === "custom"}
          aria-label="Custom views"
          className={`flex h-10 items-center justify-center gap-1.5 border-l border-border px-2 text-sm ${
            openList === "custom"
              ? "bg-accent/10 font-semibold text-text-primary"
              : "text-muted hover:bg-hover-fill hover:text-text-primary"
          }`}
          onClick={() => toggleList("custom")}
          type="button"
        >
          Custom views
          {orderedCustomViews.length > 0 ? (
            <span className="text-xs font-normal text-muted">{orderedCustomViews.length}</span>
          ) : null}
          <ChevronDown
            aria-hidden
            className={openList === "custom" ? "rotate-180" : undefined}
            size={14}
          />
        </button>
      </div>
    </section>
  );
}

function CreateViewForm({
  agents,
  mailboxes,
}: {
  agents: ViewAgentOption[];
  mailboxes: MailboxOption[];
}) {
  const [state, action] = useActionState(
    async (previous: TicketViewActionState, formData: FormData) => {
      formData.set("conditions", JSON.stringify(conditionsFromFormData(formData)));
      return createTicketViewAction(previous, formData);
    },
    emptyState,
  );

  return (
    <form
      action={action}
      className="flex min-h-0 min-w-0 flex-1 flex-col border-b border-border"
    >
      <div
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3"
        key={state.success ?? "create-fields"}
      >
        <CreateViewFields agents={agents} mailboxes={mailboxes} />
      </div>
      <div className="shrink-0 border-t border-border bg-surface px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-sm">
            <input name="adminOnly" type="checkbox" value="true" />
            Only Admins can see this view
          </label>
          <PendingButton pendingLabel="Creating…">Create view</PendingButton>
        </div>
        <p aria-live="polite" className="min-h-4 pt-1 text-xs">
          {state.error ? (
            <span className="text-danger">{state.error}</span>
          ) : state.success ? (
            <span className="text-success">{state.success}</span>
          ) : null}
        </p>
      </div>
    </form>
  );
}

function CreateViewFields({
  agents,
  mailboxes,
}: {
  agents: ViewAgentOption[];
  mailboxes: MailboxOption[];
}) {
  const [name, setName] = useState("");
  const slug = slugFromViewName(name);

  return (
    <>
      <header>
        <h3 className="text-sm font-semibold">Create view</h3>
        <p className="mt-0.5 text-sm text-muted">
          Build team views with reusable conditions and sorting.
        </p>
      </header>
      <label className="block text-sm font-medium">
        Name
        <input
          className="ui-field mt-1 h-9 w-full px-3"
          name="name"
          onChange={(event) => setName(event.currentTarget.value)}
          required
          value={name}
        />
      </label>
      <p className="text-xs text-muted">
        {slug ? `URL: ${slug}` : "Add letters or numbers to create a URL."}
      </p>
      <label className="block text-sm font-medium">
        Description
        <input
          className="ui-field mt-1 h-9 w-full px-3"
          name="description"
          placeholder="What this view is for."
        />
      </label>
      <label className="block text-sm font-medium">
        Sort
        <select className="ui-field mt-1 h-9 w-full px-3" defaultValue="NEWEST" name="sort">
          {TICKET_VIEW_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <ConditionFields agents={agents} mailboxes={mailboxes} />
    </>
  );
}

function EditViewForm({
  agents,
  mailboxes,
  view,
}: {
  agents: ViewAgentOption[];
  mailboxes: MailboxOption[];
  view: TicketViewWithCount;
}) {
  const [updateState, updateAction] = useActionState(
    async (previous: TicketViewActionState, formData: FormData) => {
      formData.set("conditions", JSON.stringify(conditionsFromFormData(formData)));
      return updateTicketViewAction(previous, formData);
    },
    emptyState,
  );
  const [deleteState, deleteAction] = useActionState(deleteTicketViewAction, emptyState);

  return (
    <div className="space-y-3">
      <form action={updateAction} className="space-y-3">
        <input name="id" type="hidden" value={view.id} />
        <label className="block text-sm font-medium">
          Name
          <input
            className="ui-field mt-1 h-9 w-full px-3"
            defaultValue={view.name}
            name="name"
            required
          />
        </label>
        <label className="block text-sm font-medium">
          Description
          <input
            className="ui-field mt-1 h-9 w-full px-3"
            defaultValue={view.description}
            name="description"
            placeholder="What this view is for."
          />
        </label>
        <label className="block text-sm font-medium">
          Sort
          <select
            className="ui-field mt-1 h-9 w-full px-3"
            defaultValue={view.sort}
            name="sort"
          >
            {TICKET_VIEW_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <ConditionFields agents={agents} conditions={view.conditions} mailboxes={mailboxes} />
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              defaultChecked={view.adminOnly}
              name="adminOnly"
              type="checkbox"
              value="true"
            />
            Only Admins can see this view
          </label>
          <PendingButton pendingLabel="Saving…">Save view</PendingButton>
        </div>
        <p aria-live="polite" className="min-h-4 text-xs">
          {updateState.error ? (
            <span className="text-danger">{updateState.error}</span>
          ) : updateState.success ? (
            <span className="text-success">{updateState.success}</span>
          ) : null}
        </p>
      </form>

      <form
        action={deleteAction}
        onSubmit={(event) => {
          if (!window.confirm("Delete this custom ticket view?")) {
            event.preventDefault();
          }
        }}
      >
        <input name="id" type="hidden" value={view.id} />
        <PendingButton
          className="ui-btn border-danger/35 px-3 py-2 text-danger"
          pendingLabel="Deleting…"
        >
          Delete view
        </PendingButton>
        <p aria-live="polite" className="mt-2 min-h-4 text-xs">
          {deleteState.error ? (
            <span className="text-danger">{deleteState.error}</span>
          ) : deleteState.success ? (
            <span className="text-success">{deleteState.success}</span>
          ) : null}
        </p>
      </form>
    </div>
  );
}

function ConditionFields({
  agents,
  conditions,
  mailboxes,
}: {
  agents: ViewAgentOption[];
  conditions?: TicketViewConditions;
  mailboxes: MailboxOption[];
}) {
  const [assignmentScope, setAssignmentScope] = useState<TicketViewAssignmentScope>(
    conditions?.assignmentScope ?? "ALL",
  );

  return (
    <div className="space-y-3 rounded-lg border border-border/70 bg-background/30 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Include
          <select
            className="ui-field mt-1 h-9 w-full px-3"
            defaultValue={conditions?.work ?? "WORK_ONLY"}
            name="work"
          >
            <option value="WORK_ONLY">Work tickets</option>
            <option value="NOISE_ONLY">Noise only</option>
            <option value="BOTH">Work and noise</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-muted">
            Noise is system mail and out-of-office. Most views stay on work tickets.
          </span>
        </label>
        <label className="block text-sm font-medium">
          Whose tickets
          <select
            className="ui-field mt-1 h-9 w-full px-3"
            name="assignmentScope"
            onChange={(event) =>
              setAssignmentScope(event.currentTarget.value as TicketViewAssignmentScope)
            }
            value={assignmentScope}
          >
            <option value="ALL">Anyone</option>
            <option value="UNASSIGNED">Unassigned</option>
            <option value="ME">Mine</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-muted">
            Executives can only use Mine, or views marked Admin-only.
          </span>
        </label>
      </div>

      {assignmentScope === "UNASSIGNED" ? null : (
        <label className="block text-sm font-medium">
          Assigned to
          <select
            className="ui-field mt-1 h-9 w-full px-3"
            defaultValue={conditions?.assigneeId ?? ""}
            name="assigneeId"
          >
            <option value="">Any person</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} - {agent.employeeId}
              </option>
            ))}
          </select>
        </label>
      )}

      <CheckGroup
        columns={2}
        defaultValues={conditions?.statuses ?? []}
        label="Statuses"
        name="statuses"
        options={TICKET_STATUSES.map((status) => ({
          label: statusLabel(status),
          value: status,
        }))}
      />
      <CheckGroup
        columns={2}
        defaultValues={conditions?.priorities ?? []}
        label="Priorities"
        name="priorities"
        options={TICKET_PRIORITIES.map((priority) => ({
          label: priorityLabel(priority),
          value: priority,
        }))}
      />
      <CheckGroup
        columns={1}
        defaultValues={conditions?.categories ?? []}
        label="Categories"
        name="categories"
        options={TICKET_CATEGORIES.map((category) => ({
          label: categoryLabel(category),
          value: category,
        }))}
      />
      <CheckGroup
        columns={1}
        defaultValues={conditions?.mailboxIds ?? []}
        label="Mailboxes"
        name="mailboxIds"
        options={mailboxes.map((mailbox) => ({
          label: mailbox.address,
          title: mailbox.address,
          value: mailbox.id,
        }))}
      />

      <label className="block text-sm font-medium">
        Due within (hours)
        <input
          className="ui-field mt-1 h-9 w-full px-3"
          defaultValue={conditions?.dueInHours ?? ""}
          max={168}
          min={1}
          name="dueInHours"
          type="number"
        />
        <span className="mt-1 block text-xs font-normal text-muted">
          First-response due in this many hours. Leave blank for any.
        </span>
      </label>

      <label className="block text-sm">
        <span className="inline-flex items-center gap-2">
          <input
            defaultChecked={conditions?.needsFirstResponse ?? false}
            name="needsFirstResponse"
            type="checkbox"
            value="true"
          />
          Needs first response
        </span>
        <span className="mt-1 block text-xs text-muted">
          Only tickets that have not had a first reply.
        </span>
      </label>

      <div className="space-y-3">
        <TagChipField
          defaultValue={conditions?.tagsAny ?? []}
          hint="Match tickets that have at least one of these tags."
          label="Any of these tags"
          name="tagsAny"
        />
        <TagChipField
          defaultValue={conditions?.tagsAll ?? []}
          hint="Match tickets that have every one of these tags."
          label="All of these tags"
          name="tagsAll"
        />
      </div>
    </div>
  );
}

function CheckGroup({
  columns,
  defaultValues,
  label,
  name,
  options,
}: {
  columns: 1 | 2;
  defaultValues: readonly string[];
  label: string;
  name: string;
  options: Array<{ label: string; title?: string; value: string }>;
}) {
  const selected = new Set(defaultValues);
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <p className="mt-0.5 text-xs text-muted">Leave unchecked to include all.</p>
      <div
        className={`mt-1.5 grid gap-1.5 ${columns === 2 ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {options.map((option) => (
          <label
            className="inline-flex min-w-0 items-start gap-2 text-sm"
            key={option.value}
            title={option.title}
          >
            <input
              className="mt-0.5 shrink-0"
              defaultChecked={selected.has(option.value)}
              name={name}
              type="checkbox"
              value={option.value}
            />
            <span className="min-w-0 break-words">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TagChipField({
  defaultValue,
  hint,
  label,
  name,
}: {
  defaultValue: readonly string[];
  hint: string;
  label: string;
  name: string;
}) {
  const [tags, setTags] = useState<string[]>([...defaultValue]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  function addPieces(pieces: readonly string[]) {
    const incoming = pieces.map((piece) => piece.trim().toLowerCase()).filter(Boolean);
    if (incoming.length === 0) {
      return;
    }
    try {
      setTags(parseTicketTags([...tags, ...incoming].join(", ")));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Use valid tags.");
    }
  }

  function onDraftChange(value: string) {
    if (!value.includes(",")) {
      setDraft(value);
      return;
    }
    const parts = value.split(",");
    const last = parts.pop() ?? "";
    addPieces(parts);
    setDraft(last);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addPieces([draft]);
      setDraft("");
      return;
    }
    if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      setTags(tags.slice(0, -1));
    }
  }

  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <p className="mt-0.5 text-xs text-muted">{hint}</p>
      <input name={name} type="hidden" value={tags.join(", ")} />
      <div className="mt-1.5 flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-border bg-background px-2 py-1">
        {tags.map((tag) => (
          <span
            className="inline-flex max-w-full items-center gap-1 rounded-full bg-hover-fill px-2 py-0.5 text-xs font-medium"
            key={tag}
          >
            <span className="truncate">{tag}</span>
            <button
              aria-label={`Remove ${tag}`}
              className="text-muted"
              onClick={() => setTags(tags.filter((current) => current !== tag))}
              type="button"
            >
              ×
            </button>
          </span>
        ))}
        <input
          aria-label={label}
          className="min-w-24 flex-1 bg-transparent py-1 text-sm outline-none"
          onBlur={() => {
            if (draft.trim()) {
              addPieces([draft]);
              setDraft("");
            }
          }}
          onChange={(event) => onDraftChange(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          placeholder={tags.length === 0 ? "vip" : undefined}
          value={draft}
        />
      </div>
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : null}
    </fieldset>
  );
}

function conditionsFromFormData(formData: FormData): TicketViewConditions {
  const statuses = readArray(formData, "statuses") as TicketStatus[];
  const priorities = readArray(formData, "priorities") as TicketPriority[];
  const categories = readArray(formData, "categories") as TicketCategory[];
  const mailboxIds = readArray(formData, "mailboxIds");
  const tagsAny = readCommaArray(formData, "tagsAny");
  const tagsAll = readCommaArray(formData, "tagsAll");
  const assigneeId = String(formData.get("assigneeId") ?? "").trim();
  const dueInHours = Number(String(formData.get("dueInHours") ?? "").trim());

  return {
    assignmentScope: String(formData.get("assignmentScope") ?? "ALL") as
      | "ALL"
      | "UNASSIGNED"
      | "ME",
    work: String(formData.get("work") ?? "WORK_ONLY") as
      | "WORK_ONLY"
      | "NOISE_ONLY"
      | "BOTH",
    needsFirstResponse: String(formData.get("needsFirstResponse") ?? "") === "true",
    statuses: statuses.length > 0 ? statuses : undefined,
    priorities: priorities.length > 0 ? priorities : undefined,
    categories: categories.length > 0 ? categories : undefined,
    mailboxIds: mailboxIds.length > 0 ? mailboxIds : undefined,
    assigneeId: assigneeId || undefined,
    dueInHours: Number.isFinite(dueInHours) && dueInHours > 0 ? dueInHours : undefined,
    tagsAny: tagsAny.length > 0 ? tagsAny : undefined,
    tagsAll: tagsAll.length > 0 ? tagsAll : undefined,
  };
}

function readArray(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((value) => String(value).trim())
    .filter((value) => value.length > 0);
}

function readCommaArray(formData: FormData, key: string): string[] {
  return String(formData.get(key) ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0);
}

function move(values: string[], from: number, to: number): string[] {
  const next = [...values];
  const [item] = next.splice(from, 1);
  if (!item) {
    return values;
  }
  next.splice(to, 0, item);
  return next;
}
