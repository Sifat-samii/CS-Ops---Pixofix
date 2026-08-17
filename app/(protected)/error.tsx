"use client";

import { useTransition } from "react";

export default function ProtectedError({ reset }: { reset: () => void }) {
  const [retrying, startRetry] = useTransition();
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <section className="ui-panel w-full max-w-lg p-6 text-center">
        <h1 className="ui-title">Workspace unavailable</h1>
        <p className="ui-subtitle mx-auto">
          We could not load this protected workspace. Your session was not
          changed.
        </p>
        <button
          className="ui-btn ui-btn-primary mx-auto mt-5 h-10 px-5"
          disabled={retrying}
          onClick={() => startRetry(reset)}
          type="button"
        >
          {retrying ? "Trying again…" : "Try again"}
        </button>
      </section>
    </main>
  );
}
