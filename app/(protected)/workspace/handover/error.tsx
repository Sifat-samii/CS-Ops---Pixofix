"use client";

export default function HandoverError({ reset }: { reset: () => void }) {
  return (
    <section className="ui-panel-dashed" role="alert">
      <div>
        <h1 className="text-lg font-semibold">Handover unavailable</h1>
        <p className="mt-1 text-sm text-muted">
          We could not load shift handovers. No ticket assignments were changed.
        </p>
        <button className="ui-btn ui-btn-primary mt-4" onClick={reset} type="button">
          Try again
        </button>
      </div>
    </section>
  );
}
