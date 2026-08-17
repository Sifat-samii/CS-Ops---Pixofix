"use client";

export function ModuleLoading({ label }: { label: string }) {
  return (
    <div className="ui-panel-dashed">
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}

export function ModuleError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="ui-panel-dashed">
      <div>
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-muted">
          {error.message || "This page could not be loaded."}
        </p>
        <button
          className="ui-btn ui-btn-primary mt-5 px-4 py-2.5"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
