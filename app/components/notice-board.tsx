"use client";

import { useActionState, useState } from "react";

import {
  createNoticeAction,
  deleteNoticeAction,
  updateNoticeAction,
  type NoticeActionState,
} from "../(protected)/notice/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";

type NoticeRow = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  expiresAt: string | null;
  expired: boolean;
  createdAt: string;
  createdByName: string;
};

const emptyState: NoticeActionState = {};
const fieldClass = "ui-field mt-1 w-full px-3 py-2 text-sm";

export function NoticeBoard({ notices }: { notices: NoticeRow[] }) {
  const [creating, setCreating] = useState(false);
  return (
    <main aria-labelledby="notice-title">
      <PageHeader
        kicker="Operations"
        title="Notice board"
        titleId="notice-title"
        subtitle="Publish in-app operational updates. Pinned active notices appear on the Support Desk."
        actions={
          <button className="ui-btn ui-btn-primary px-4 py-2" onClick={() => setCreating(true)} type="button">
            New notice
          </button>
        }
      />

      {notices.length === 0 ? (
        <section className="ui-panel-dashed">
          <div><h2 className="text-lg font-semibold">No notices yet</h2><p className="mt-1 text-sm text-muted">Publish the first in-app update for CS Ops.</p></div>
        </section>
      ) : (
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Notices">
          {notices.map((notice) => <NoticeCard key={notice.id} notice={notice} />)}
        </section>
      )}

      {creating ? <CreateNoticeDialog onClose={() => setCreating(false)} /> : null}
    </main>
  );
}

function NoticeCard({ notice }: { notice: NoticeRow }) {
  const [editing, setEditing] = useState(false);
  return (
    <article className="ui-panel flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap gap-2">
            {notice.pinned ? <span className="ui-pill bg-accent/15 text-accent">Pinned</span> : null}
            {notice.expired ? <span className="ui-pill bg-danger/15 text-danger">Expired</span> : <span className="ui-pill bg-success/15 text-success">Active</span>}
          </div>
          <h2 className="mt-2 text-lg font-semibold">{notice.title}</h2>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted">{notice.body}</p>
      <p className="mt-4 text-xs text-muted">
        Published by {notice.createdByName} · {new Date(notice.createdAt).toLocaleString()}
        {notice.expiresAt ? ` · Expires ${new Date(notice.expiresAt).toLocaleString()}` : " · No expiry"}
      </p>
      <button className="ui-btn mt-4 self-start px-3 py-2" onClick={() => setEditing(true)} type="button">Edit notice</button>
      {editing ? <EditNoticeDialog notice={notice} onClose={() => setEditing(false)} /> : null}
    </article>
  );
}

function CreateNoticeDialog({ onClose }: { onClose: () => void }) {
  const [state, action] = useActionState(createNoticeAction, emptyState);
  return (
    <Dialog onClose={onClose} title="New notice">
      <form action={action} className="space-y-3">
        <NoticeFields />
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-4 py-2" onClick={onClose} type="button">Cancel</button>
          <PendingButton pendingLabel="Publishing…">Publish notice</PendingButton>
        </div>
        <ActionFeedback state={state} />
      </form>
    </Dialog>
  );
}

function EditNoticeDialog({ notice, onClose }: { notice: NoticeRow; onClose: () => void }) {
  const [updateState, updateAction] = useActionState(updateNoticeAction, emptyState);
  const [deleteState, deleteAction] = useActionState(deleteNoticeAction, emptyState);
  return (
    <Dialog onClose={onClose} title="Edit notice">
      <form action={updateAction} className="space-y-3">
        <input name="noticeId" type="hidden" value={notice.id} />
        <NoticeFields notice={notice} />
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-4 py-2" onClick={onClose} type="button">Cancel</button>
          <PendingButton pendingLabel="Saving…">Save notice</PendingButton>
        </div>
        <ActionFeedback state={updateState} />
      </form>
      <form action={deleteAction} className="mt-5 border-t border-border pt-4">
        <input name="noticeId" type="hidden" value={notice.id} />
        <PendingButton className="ui-btn border-danger/40 px-4 py-2 text-danger" pendingLabel="Deleting…">Delete notice</PendingButton>
        <ActionFeedback state={deleteState} />
      </form>
    </Dialog>
  );
}

function NoticeFields({ notice }: { notice?: NoticeRow }) {
  return (
    <>
      <label className="block text-sm font-medium">Notice title<input aria-label="Notice title" className={fieldClass} defaultValue={notice?.title} name="title" required /></label>
      <label className="block text-sm font-medium">Notice details<textarea aria-label="Notice details" className={`${fieldClass} min-h-32`} defaultValue={notice?.body} name="body" required /></label>
      <label className="block text-sm font-medium">Expires at (optional)<input className={fieldClass} defaultValue={toLocalDateTime(notice?.expiresAt)} name="expiresAt" type="datetime-local" /></label>
      <label className="flex items-center gap-2 text-sm"><input defaultChecked={notice?.pinned} name="pinned" type="checkbox" /> Pin to Support Desk</label>
    </>
  );
}

function Dialog({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" onClick={onClose}>
      <section aria-modal="true" className="ui-panel my-8 w-full max-w-xl p-5" onClick={(event) => event.stopPropagation()} role="dialog">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button aria-label="Close" className="ui-btn h-9 w-9" onClick={onClose} type="button">×</button></div>
        {children}
      </section>
    </div>
  );
}

function ActionFeedback({ state }: { state: NoticeActionState }) {
  return <>{state.success ? <p className="mt-2 text-sm text-success" role="status">{state.success}</p> : null}<FormError message={state.error} /></>;
}

function toLocalDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
