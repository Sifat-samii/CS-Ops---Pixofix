"use client";

import { useActionState } from "react";

import {
  createReplyTemplateAction,
  deleteReplyTemplateAction,
  updateReplyTemplateAction,
  type TicketActionState,
} from "../(protected)/tickets/actions";
import { PendingButton } from "./pending-button";
import { PageHeader } from "./page-header";

const initialState: TicketActionState = {};

export function ReplyTemplatesAdmin({
  mailboxes,
  templates,
}: {
  mailboxes: Array<{ id: string; address: string }>;
  templates: Array<{
    id: string;
    title: string;
    body: string;
    sortOrder: number;
    mailboxId: string | null;
    mailbox: { address: string } | null;
  }>;
}) {
  return (
    <section className="space-y-6">
      <PageHeader
        kicker="Workspace"
        subtitle="Shared reply templates with merge fields: {ticketNumber}, {customerFirstName}, {projectReference}, {clientDue}"
        title="Reply Templates"
      />
      <CreateTemplateForm mailboxes={mailboxes} />
      <div className="space-y-4">
        {templates.length === 0 ? (
          <div className="ui-panel-dashed">
            <p className="text-sm text-muted">No templates yet.</p>
          </div>
        ) : (
          templates.map((template) => (
            <TemplateEditor
              key={template.id}
              mailboxes={mailboxes}
              template={template}
            />
          ))
        )}
      </div>
    </section>
  );
}

function CreateTemplateForm({
  mailboxes,
}: {
  mailboxes: Array<{ id: string; address: string }>;
}) {
  const [state, action] = useActionState(createReplyTemplateAction, initialState);
  return (
    <form action={action} className="ui-panel space-y-3 p-4">
      <h2 className="text-sm font-semibold">Create template</h2>
      <input
        className="ui-field w-full px-3 py-2 text-sm"
        name="title"
        placeholder="Title"
        required
      />
      <textarea
        className="ui-field min-h-24 w-full px-3 py-2 text-sm"
        name="body"
        placeholder="Body with merge fields"
        required
      />
      <label className="block text-sm">
        Mailbox scope
        <select className="ui-field mt-1 w-full px-3 py-2 text-sm" name="mailboxId">
          <option value="">All mailboxes</option>
          {mailboxes.map((mailbox) => (
            <option key={mailbox.id} value={mailbox.id}>
              {mailbox.address}
            </option>
          ))}
        </select>
      </label>
      <PendingButton pendingLabel="Creating…">Create</PendingButton>
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}

function TemplateEditor({
  mailboxes,
  template,
}: {
  mailboxes: Array<{ id: string; address: string }>;
  template: {
    id: string;
    title: string;
    body: string;
    sortOrder: number;
    mailboxId: string | null;
    mailbox: { address: string } | null;
  };
}) {
  const [updateState, updateAction] = useActionState(
    updateReplyTemplateAction,
    initialState,
  );
  const [deleteState, deleteAction] = useActionState(
    deleteReplyTemplateAction,
    initialState,
  );
  return (
    <div className="ui-panel space-y-3 p-4">
      <p className="text-xs text-muted">
        {template.mailbox?.address ?? "All mailboxes"}
      </p>
      <form action={updateAction} className="space-y-3">
        <input name="templateId" type="hidden" value={template.id} />
        <input
          className="ui-field w-full px-3 py-2 text-sm"
          defaultValue={template.title}
          name="title"
          required
        />
        <textarea
          className="ui-field min-h-24 w-full px-3 py-2 text-sm"
          defaultValue={template.body}
          name="body"
          required
        />
        <label className="block text-sm">
          Mailbox scope
          <select
            className="ui-field mt-1 w-full px-3 py-2 text-sm"
            defaultValue={template.mailboxId ?? ""}
            name="mailboxId"
          >
            <option value="">All mailboxes</option>
            {mailboxes.map((mailbox) => (
              <option key={mailbox.id} value={mailbox.id}>
                {mailbox.address}
              </option>
            ))}
          </select>
        </label>
        <input
          className="ui-field w-24 px-3 py-2 text-sm"
          defaultValue={template.sortOrder}
          name="sortOrder"
          type="number"
        />
        <PendingButton pendingLabel="Saving…">Save</PendingButton>
        {updateState.error ? (
          <p className="text-sm text-danger">{updateState.error}</p>
        ) : null}
      </form>
      <form action={deleteAction}>
        <input name="templateId" type="hidden" value={template.id} />
        <PendingButton
          className="ui-btn px-3 py-2 text-danger"
          pendingLabel="Deleting…"
        >
          Delete
        </PendingButton>
        {deleteState.error ? (
          <p className="text-sm text-danger">{deleteState.error}</p>
        ) : null}
      </form>
    </div>
  );
}
