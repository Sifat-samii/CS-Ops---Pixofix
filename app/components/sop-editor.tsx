"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import {
  deleteProcedureAction,
  reorderStepsAction,
  updateProcedureAction,
  upsertScenarioAction,
  upsertStepAction,
  type SopActionState,
} from "../(protected)/sop/actions";
import { FormError } from "./form-error";
import { PageHeader } from "./page-header";
import { PendingButton } from "./pending-button";

export type SopEditorProcedure = {
  id: string;
  code: string;
  title: string;
  description: string;
  roleTag: string;
  clientTag: string | null;
  categoryTag: string | null;
  ruleText: string;
  published: boolean;
  sortOrder: number;
  scenarios: Array<{
    id: string;
    name: string;
    steps: Array<{
      id: string;
      title: string;
      description: string;
      actionItem: string;
      appPath: string | null;
      priority: "NORMAL" | "HIGH" | "CRITICAL";
    }>;
  }>;
};

const emptyState: SopActionState = {};
const fieldClass = "ui-field w-full px-3 py-2 text-sm";

export function SopEditor({ procedure }: { procedure: SopEditorProcedure }) {
  const [state, action] = useActionState(updateProcedureAction, emptyState);
  return (
    <section aria-labelledby="page-title">
      <PageHeader
        actions={<div className="flex gap-2"><Link className="ui-btn px-4 py-2" href={`/sop/${procedure.id}`}>Preview</Link><Link className="ui-btn px-4 py-2" href="/sop">Back to library</Link></div>}
        kicker={procedure.code}
        subtitle="Edit metadata, scenarios, and checklist steps. Save changes before previewing."
        title="Edit procedure"
        titleId="page-title"
      />

      <form action={action} className="ui-panel grid gap-4 p-5 lg:grid-cols-2">
        <input name="procedureId" type="hidden" value={procedure.id} />
        <label className="text-sm font-medium">Code<input className={`${fieldClass} mt-1`} defaultValue={procedure.code} name="code" required /></label>
        <label className="text-sm font-medium">Procedure title<input className={`${fieldClass} mt-1`} defaultValue={procedure.title} name="title" required /></label>
        <label className="text-sm font-medium lg:col-span-2">Description<textarea className={`${fieldClass} mt-1 min-h-20`} defaultValue={procedure.description} name="description" /></label>
        <label className="text-sm font-medium">Role tag<input className={`${fieldClass} mt-1`} defaultValue={procedure.roleTag} name="roleTag" required /></label>
        <label className="text-sm font-medium">Sort order<input className={`${fieldClass} mt-1`} defaultValue={procedure.sortOrder} min="0" name="sortOrder" type="number" /></label>
        <label className="text-sm font-medium">Category tag<input className={`${fieldClass} mt-1`} defaultValue={procedure.categoryTag ?? ""} name="categoryTag" /></label>
        <label className="text-sm font-medium">Client tag<input className={`${fieldClass} mt-1`} defaultValue={procedure.clientTag ?? ""} name="clientTag" /></label>
        <label className="text-sm font-medium lg:col-span-2">Completion rule<textarea className={`${fieldClass} mt-1 min-h-24`} defaultValue={procedure.ruleText} name="ruleText" /></label>
        <label className="flex items-center gap-2 text-sm"><input defaultChecked={procedure.published} name="published" type="checkbox" /> Published</label>
        <div className="flex items-center justify-end gap-3 lg:col-span-2">
          <ActionFeedback state={state} />
          <PendingButton pendingLabel="Saving…">Save procedure</PendingButton>
        </div>
      </form>

      <div className="mt-7 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Scenarios and steps</h2>
          <p className="mt-1 text-sm text-muted">Checklist order is the wizard order.</p>
        </div>
      </div>
      <div className="mt-4 space-y-5">
        {procedure.scenarios.map((scenario) => (
          <ScenarioEditor key={scenario.id} procedureId={procedure.id} scenario={scenario} />
        ))}
        {procedure.scenarios.length === 0 ? (
          <div className="ui-panel-dashed"><p className="text-sm text-muted">No scenarios yet. Add the first one below.</p></div>
        ) : null}
        <ScenarioForm procedureId={procedure.id} />
      </div>
      <DeleteProcedure procedureId={procedure.id} />
    </section>
  );
}

function ScenarioEditor({
  procedureId,
  scenario,
}: {
  procedureId: string;
  scenario: SopEditorProcedure["scenarios"][number];
}) {
  const [state, action] = useActionState(upsertScenarioAction, emptyState);
  return (
    <article className="ui-panel p-5">
      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input name="procedureId" type="hidden" value={procedureId} />
        <input name="scenarioId" type="hidden" value={scenario.id} />
        <label className="flex-1 text-sm font-medium">Scenario name<input className={`${fieldClass} mt-1`} defaultValue={scenario.name} name="name" required /></label>
        <PendingButton className="ui-btn px-3 py-2" pendingLabel="Saving…">Save scenario</PendingButton>
      </form>
      <ActionFeedback state={state} />
      <div className="mt-4 space-y-3">
        {scenario.steps.map((step, index) => (
          <StepEditor
            allStepIds={scenario.steps.map(({ id }) => id)}
            index={index}
            key={step.id}
            procedureId={procedureId}
            scenarioId={scenario.id}
            step={step}
          />
        ))}
        <StepForm procedureId={procedureId} scenarioId={scenario.id} />
      </div>
    </article>
  );
}

function ScenarioForm({ procedureId }: { procedureId: string }) {
  const [state, action] = useActionState(upsertScenarioAction, emptyState);
  return (
    <form action={action} className="ui-panel-dashed flex flex-col gap-2 sm:flex-row sm:items-end">
      <input name="procedureId" type="hidden" value={procedureId} />
      <label className="flex-1 text-sm font-medium">New scenario<input className={`${fieldClass} mt-1`} name="name" placeholder="Scenario name" required /></label>
      <PendingButton pendingLabel="Adding…">Add scenario</PendingButton>
      <FormError message={state.error} />
    </form>
  );
}

function StepEditor({
  allStepIds,
  index,
  procedureId,
  scenarioId,
  step,
}: {
  allStepIds: string[];
  index: number;
  procedureId: string;
  scenarioId: string;
  step: SopEditorProcedure["scenarios"][number]["steps"][number];
}) {
  const [state, action] = useActionState(upsertStepAction, emptyState);
  return (
    <details className="rounded-xl border border-border p-4" open={index === 0}>
      <summary className="cursor-pointer font-medium">{index + 1}. {step.title} <span className="ml-2 text-xs text-muted">{step.priority}</span></summary>
      <form action={action} className="mt-4 grid gap-3 md:grid-cols-2">
        <input name="procedureId" type="hidden" value={procedureId} />
        <input name="scenarioId" type="hidden" value={scenarioId} />
        <input name="stepId" type="hidden" value={step.id} />
        <label className="text-sm font-medium">Title<input className={`${fieldClass} mt-1`} defaultValue={step.title} name="title" required /></label>
        <label className="text-sm font-medium">Priority<select className={`${fieldClass} mt-1`} defaultValue={step.priority} name="priority"><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option></select></label>
        <label className="text-sm font-medium md:col-span-2">Description<textarea className={`${fieldClass} mt-1 min-h-20`} defaultValue={step.description} name="description" /></label>
        <label className="text-sm font-medium">Checkbox requirement<input className={`${fieldClass} mt-1`} defaultValue={step.actionItem} name="actionItem" /></label>
        <label className="text-sm font-medium">CS Ops path<input className={`${fieldClass} mt-1`} defaultValue={step.appPath ?? ""} name="appPath" placeholder="/workspace/support-desk" /></label>
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <PendingButton className="ui-btn ui-btn-primary px-3 py-2 text-sm" pendingLabel="Saving…">Save step</PendingButton>
          <ActionFeedback state={state} />
        </div>
      </form>
      <div className="mt-2 flex flex-wrap gap-2">
        {index > 0 ? <MoveStep direction="up" allStepIds={allStepIds} index={index} procedureId={procedureId} scenarioId={scenarioId} /> : null}
        {index < allStepIds.length - 1 ? <MoveStep direction="down" allStepIds={allStepIds} index={index} procedureId={procedureId} scenarioId={scenarioId} /> : null}
      </div>
    </details>
  );
}

function StepForm({ procedureId, scenarioId }: { procedureId: string; scenarioId: string }) {
  const [state, action] = useActionState(upsertStepAction, emptyState);
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-dashed border-border p-4 md:grid-cols-2">
      <input name="procedureId" type="hidden" value={procedureId} />
      <input name="scenarioId" type="hidden" value={scenarioId} />
      <h3 className="font-semibold md:col-span-2">Add step</h3>
      <label className="text-sm font-medium">Title<input className={`${fieldClass} mt-1`} name="title" required /></label>
      <label className="text-sm font-medium">Priority<select className={`${fieldClass} mt-1`} name="priority"><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option></select></label>
      <label className="text-sm font-medium md:col-span-2">Description<textarea className={`${fieldClass} mt-1 min-h-20`} name="description" /></label>
      <label className="text-sm font-medium">Checkbox requirement<input className={`${fieldClass} mt-1`} defaultValue="I confirm this step is complete." name="actionItem" /></label>
      <label className="text-sm font-medium">CS Ops path<input className={`${fieldClass} mt-1`} name="appPath" /></label>
      <div className="md:col-span-2"><PendingButton pendingLabel="Adding…">Add step</PendingButton><FormError message={state.error} /></div>
    </form>
  );
}

function MoveStep({ direction, allStepIds, index, procedureId, scenarioId }: { direction: "up" | "down"; allStepIds: string[]; index: number; procedureId: string; scenarioId: string }) {
  const [state, action] = useActionState(reorderStepsAction, emptyState);
  const target = direction === "up" ? index - 1 : index + 1;
  const reordered = [...allStepIds];
  [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
  return (
    <form action={action}>
      <input name="procedureId" type="hidden" value={procedureId} />
      <input name="scenarioId" type="hidden" value={scenarioId} />
      {reordered.map((id) => <input key={id} name="stepIds" type="hidden" value={id} />)}
      <PendingButton className="ui-btn px-2.5 py-2 text-xs" pendingLabel="Moving…">Move {direction}</PendingButton>
      <FormError message={state.error} />
    </form>
  );
}

function DeleteProcedure({ procedureId }: { procedureId: string }) {
  const router = useRouter();
  const [state, action] = useActionState(deleteProcedureAction, emptyState);
  useEffect(() => {
    if (state.deleted) router.push("/sop");
  }, [router, state.deleted]);
  return (
    <form action={action} className="mt-8 border-t border-border pt-5">
      <input name="procedureId" type="hidden" value={procedureId} />
      <PendingButton className="ui-btn border-danger/40 px-3 py-2 text-sm text-danger" pendingLabel="Deleting…">Delete procedure</PendingButton>
      <FormError message={state.error} />
    </form>
  );
}

function ActionFeedback({ state }: { state: SopActionState }) {
  return <><FormError message={state.error} /><p aria-live="polite" className="text-sm text-success">{state.success ?? ""}</p></>;
}
