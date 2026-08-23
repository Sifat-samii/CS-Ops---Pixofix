"use client";

export default function NoticeError({ reset }: { reset: () => void }) {
  return (
    <main className="ui-panel-dashed" role="alert">
      <div>
        <h1 className="text-lg font-semibold">Notices could not be loaded</h1>
        <p className="mt-1 text-sm text-muted">The in-app notice board is temporarily unavailable.</p>
        <button className="ui-btn ui-btn-primary mt-4" onClick={reset} type="button">Try again</button>
      </div>
    </main>
  );
}
