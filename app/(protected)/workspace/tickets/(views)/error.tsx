"use client";

export default function TicketViewsError({ reset }: { reset: () => void }) {
  return (
    <section className="ui-panel-dashed" role="alert">
      <div>
        <h1 className="text-lg font-semibold">Ticket views could not be loaded</h1>
        <p className="mt-1 text-sm text-muted">
          The ticket management views are temporarily unavailable.
        </p>
        <button className="ui-btn ui-btn-primary mt-4" onClick={reset} type="button">
          Try again
        </button>
      </div>
    </section>
  );
}
