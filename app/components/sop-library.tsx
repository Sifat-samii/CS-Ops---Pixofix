"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import {
  createProcedureAction,
  importProcedureAction,
  toggleProcedurePublishedAction,
  type SopActionState,
} from "../(protected)/sop/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";

export type SopLibraryRow = {
  id: string;
  code: string;
  title: string;
  description: string;
  roleTag: string;
  categoryTag: string | null;
  clientTag: string | null;
  published: boolean;
  scenarioCount: number;
  stepCount: number;
};

const emptyState: SopActionState = {};
const fieldClass = "ui-field w-full px-3 py-2 text-sm";

export function SopLibrary({
  isAdmin,
  rows,
  search,
}: {
  isAdmin: boolean;
  rows: SopLibraryRow[];
  search: string;
}) {
  const [newOpen, setNewOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  return (
    <section aria-labelledby="page-title">
      <PageHeader
        actions={
          isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <button className="ui-btn px-4 py-2" onClick={() => setImportOpen(true)} type="button">
                Import AI text
              </button>
              <button className="ui-btn ui-btn-primary px-4 py-2" onClick={() => setNewOpen(true)} type="button">
                New procedure
              </button>
            </div>
          ) : null
        }
        kicker="Knowledge base"
        subtitle={
          isAdmin
            ? "Author and publish CS Ops procedures. Unpublished drafts remain Admin-only."
            : "Run approved procedures as guided checklists. Completion stays in this browser session."
        }
        title="SOP library"
        titleId="page-title"
      />

      <form action="/sop" className="mb-5 flex max-w-xl gap-2" method="get">
        <label className="sr-only" htmlFor="sop-search">Search procedures</label>
        <input className={fieldClass} defaultValue={search} id="sop-search" name="q" placeholder="Search code, title, or description" />
        <button className="ui-btn px-4 py-2" type="submit">Search</button>
      </form>

      {rows.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No procedures found</h2>
            <p className="mt-1 text-sm text-muted">
              {search ? "Try a broader search." : isAdmin ? "Create the first CS Ops procedure." : "No published procedures are available yet."}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => <ProcedureCard isAdmin={isAdmin} key={row.id} row={row} />)}
        </div>
      )}

      {newOpen ? <NewProcedureDialog onClose={() => setNewOpen(false)} /> : null}
      {importOpen ? <ImportProcedureDialog onClose={() => setImportOpen(false)} /> : null}
    </section>
  );
}

function ProcedureCard({ isAdmin, row }: { isAdmin: boolean; row: SopLibraryRow }) {
  const [state, action] = useActionState(toggleProcedurePublishedAction, emptyState);
  return (
    <article className="ui-panel flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="ui-kicker">{row.code}</p>
          <h2 className="mt-1 text-lg font-semibold">{row.title}</h2>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${row.published ? "border-success/30 bg-success/10 text-success" : "border-warning/30 bg-warning/10 text-warning"}`}>
          {row.published ? "Published" : "Draft"}
        </span>
      </div>
      <p className="mt-3 flex-1 text-sm leading-6 text-muted">{row.description || "No description yet."}</p>
      <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
        <span className="rounded-full border border-border px-2 py-1">{row.roleTag}</span>
        {row.categoryTag ? <span className="rounded-full border border-border px-2 py-1">{row.categoryTag}</span> : null}
        <span>{row.scenarioCount} scenarios · {row.stepCount} steps</span>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Link
          aria-label={`${isAdmin ? "Preview" : "Start"} ${row.title}`}
          className="ui-btn ui-btn-primary px-3 py-2 text-sm"
          href={`/sop/${row.id}`}
        >
          {isAdmin ? "Preview" : "Start"}
        </Link>
        {isAdmin ? (
          <>
            <Link aria-label={`Edit ${row.title}`} className="ui-btn px-3 py-2 text-sm" href={`/sop/${row.id}?edit=1`}>Edit</Link>
            <form action={action}>
              <input name="procedureId" type="hidden" value={row.id} />
              <input name="published" type="hidden" value={String(!row.published)} />
              <PendingButton className="ui-btn px-3 py-2 text-sm" pendingLabel="Saving…">
                {row.published ? "Unpublish" : "Publish"}
              </PendingButton>
            </form>
          </>
        ) : null}
      </div>
      <FormError message={state.error} />
    </article>
  );
}

function NewProcedureDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [state, action] = useActionState(createProcedureAction, emptyState);
  useEffect(() => {
    if (state.createdId) router.push(`/sop/${state.createdId}?edit=1`);
  }, [router, state.createdId]);
  return (
    <Dialog title="New procedure" onClose={onClose}>
      <form action={action} className="space-y-3">
        <label className="block text-sm font-medium">Code<input className={`${fieldClass} mt-1`} name="code" placeholder="SOP-CS-05" required /></label>
        <label className="block text-sm font-medium">Title<input className={`${fieldClass} mt-1`} name="title" required /></label>
        <label className="block text-sm font-medium">Description<textarea className={`${fieldClass} mt-1 min-h-24`} name="description" /></label>
        <label className="block text-sm font-medium">Role tag<input className={`${fieldClass} mt-1`} defaultValue="CS Executive" name="roleTag" /></label>
        <label className="flex items-center gap-2 text-sm"><input name="published" type="checkbox" /> Publish now</label>
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-4 py-2" onClick={onClose} type="button">Cancel</button>
          <PendingButton pendingLabel="Creating…">Create procedure</PendingButton>
        </div>
        <FormError message={state.error} />
      </form>
    </Dialog>
  );
}

function ImportProcedureDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [state, action] = useActionState(importProcedureAction, emptyState);
  useEffect(() => {
    if (state.createdId) router.push(`/sop/${state.createdId}?edit=1`);
  }, [router, state.createdId]);
  return (
    <Dialog title="Import AI-formatted procedure" onClose={onClose}>
      <form action={action} className="space-y-3">
        <label className="block text-sm font-medium">Code<input className={`${fieldClass} mt-1`} name="code" placeholder="SOP-CS-05" required /></label>
        <label className="block text-sm font-medium">Formatted text<textarea className={`${fieldClass} mt-1 min-h-72 font-mono text-xs`} name="raw" placeholder="**Task Title:** …" required /></label>
        <p className="text-xs leading-5 text-muted">Import creates a draft. Review every scenario and step before publishing.</p>
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-4 py-2" onClick={onClose} type="button">Cancel</button>
          <PendingButton pendingLabel="Importing…">Import procedure</PendingButton>
        </div>
        <FormError message={state.error} />
      </form>
    </Dialog>
  );
}

function Dialog({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4" onClick={onClose}>
      <section aria-modal="true" className="ui-panel my-8 w-full max-w-2xl p-5" onClick={(event) => event.stopPropagation()} role="dialog">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" className="ui-btn h-9 w-9" onClick={onClose} type="button">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}
