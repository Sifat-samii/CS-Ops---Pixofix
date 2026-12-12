"use client";

export default function WorkspaceSectionError({ reset }: { reset: () => void }) {
  return (
    <section className="ui-panel-dashed" role="alert">
      <div>
        <h1 className="text-lg font-semibold">This workspace could not be loaded</h1>
        <p className="mt-1 text-sm text-muted">
          Nothing was changed. Try again, or open Ticket Views from the sidebar.
        </p>
        <button className="ui-btn ui-btn-primary mt-4" onClick={reset} type="button">
          Try again
        </button>
      </div>
    </section>
  );
}
