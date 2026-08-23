"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import type { SopEditorProcedure } from "./sop-editor";
import { PageHeader } from "./page-header";

export function SopWizard({
  canEdit,
  procedure,
}: {
  canEdit: boolean;
  procedure: SopEditorProcedure;
}) {
  const steps = useMemo(
    () =>
      procedure.scenarios.flatMap((scenario) =>
        scenario.steps.map((step) => ({ ...step, scenarioName: scenario.name })),
      ),
    [procedure.scenarios],
  );
  const [index, setIndex] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [complete, setComplete] = useState(false);

  if (steps.length === 0) {
    return (
      <section>
        <PageHeader kicker={procedure.code} title={procedure.title} subtitle={procedure.description} />
        <div className="ui-panel-dashed"><div><h2 className="text-lg font-semibold">No checklist steps</h2><p className="mt-1 text-sm text-muted">This procedure is not ready to run.</p></div></div>
      </section>
    );
  }

  if (complete) {
    return (
      <section className="mx-auto max-w-2xl">
        <div className="ui-panel p-7 text-center">
          <p className="ui-kicker">{procedure.code}</p>
          <h1 className="mt-2 text-2xl font-semibold">Procedure complete</h1>
          <p className="mt-3 text-sm leading-6 text-muted">All {steps.length} checklist steps were confirmed for this session.</p>
          {procedure.ruleText ? <div className="mt-5 rounded-xl border border-accent/30 bg-accent/10 p-4 text-left text-sm leading-6 text-text-primary"><p className="mb-1 font-semibold text-accent">Final rule</p>{procedure.ruleText}</div> : null}
          <div className="mt-6 flex justify-center gap-2">
            <Link className="ui-btn ui-btn-primary px-4 py-2" href="/sop">Back to library</Link>
            <button className="ui-btn px-4 py-2" onClick={() => { setIndex(0); setConfirmed(false); setComplete(false); }} type="button">Run again</button>
          </div>
        </div>
      </section>
    );
  }

  const step = steps[index]!;
  const last = index === steps.length - 1;
  const progress = ((index + 1) / steps.length) * 100;
  return (
    <section className="mx-auto max-w-3xl" aria-labelledby="page-title">
      <PageHeader
        actions={<div className="flex gap-2">{canEdit ? <Link className="ui-btn px-3 py-2 text-sm" href={`/sop/${procedure.id}?edit=1`}>Edit</Link> : null}<Link className="ui-btn px-3 py-2 text-sm" href="/sop">Exit</Link></div>}
        kicker={procedure.code}
        subtitle={procedure.description}
        title={procedure.title}
        titleId="page-title"
      />
      <div className="mb-4">
        <div className="flex items-center justify-between text-xs text-muted"><span>Step {index + 1} of {steps.length}</span><span>{Math.round(progress)}%</span></div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.05]"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} /></div>
      </div>
      <article className="ui-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-accent">{step.scenarioName}</p>
          {step.priority !== "NORMAL" ? <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${step.priority === "CRITICAL" ? "border-danger/30 bg-danger/10 text-danger" : "border-warning/30 bg-warning/10 text-warning"}`}>{step.priority}</span> : null}
        </div>
        <h2 className="mt-4 text-2xl font-semibold">{step.title}</h2>
        <p className="mt-3 text-sm leading-7 text-muted">{step.description}</p>
        {step.appPath ? <Link className="mt-4 inline-flex text-sm font-medium text-accent hover:underline" href={step.appPath}>Open in CS Ops →</Link> : null}
        {last && procedure.ruleText ? <div className="mt-5 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm leading-6"><p className="mb-1 font-semibold text-warning">Before completing</p>{procedure.ruleText}</div> : null}
        <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/30 p-4 text-sm font-medium">
          <input checked={confirmed} className="mt-0.5" onChange={(event) => setConfirmed(event.target.checked)} type="checkbox" />
          <span>{step.actionItem}</span>
        </label>
        <div className="mt-6 flex items-center justify-between gap-3">
          <button className="ui-btn px-4 py-2" disabled={index === 0} onClick={() => { setIndex((current) => current - 1); setConfirmed(false); }} type="button">Previous</button>
          <button className="ui-btn ui-btn-primary px-4 py-2 disabled:cursor-not-allowed disabled:opacity-50" disabled={!confirmed} onClick={() => { if (last) setComplete(true); else { setIndex((current) => current + 1); setConfirmed(false); } }} type="button">
            {last ? "Complete SOP" : "Next step"}
          </button>
        </div>
      </article>
    </section>
  );
}
