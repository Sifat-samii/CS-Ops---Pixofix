"use client";

export default function AssignmentError({ reset }: { reset: () => void }) {
  return (
    <section className="ui-panel-dashed m-6" role="alert">
      <div>
        <h1 className="text-lg font-semibold">Assignment board unavailable</h1>
        <p className="mt-1 text-sm text-muted">
          We could not load the board. No ticket assignments were changed.
        </p>
        <button className="ui-btn ui-btn-primary mt-4" onClick={reset} type="button">
          Try again
        </button>
      </div>
    </section>
  );
}
