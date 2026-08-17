"use client";

import { useTransition } from "react";

import { BrandLogo } from "./components/brand-logo";

export default function GlobalError({ reset }: { reset: () => void }) {
  const [isRetrying, startRetry] = useTransition();

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <section className="ui-panel w-full max-w-md p-6 text-center">
        <div className="mb-3 flex justify-center">
          <BrandLogo size="md" />
        </div>
        <p className="ui-kicker">TUUO</p>
        <h1 className="ui-title mt-2">Unable to load this page</h1>
        <p className="ui-subtitle mx-auto">
          The workspace encountered an unexpected error. Try loading it again.
        </p>
        <button
          className="ui-btn ui-btn-primary mx-auto mt-5 h-10 w-full"
          disabled={isRetrying}
          onClick={() => startRetry(reset)}
          type="button"
        >
          {isRetrying ? "Trying again…" : "Try again"}
        </button>
      </section>
    </main>
  );
}
