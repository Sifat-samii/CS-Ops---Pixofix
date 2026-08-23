"use client";

import { useTransition } from "react";

export default function SopError({ reset }: { reset: () => void }) {
  const [retrying, startRetry] = useTransition();
  return (
    <section className="ui-panel p-6 text-center">
      <h1 className="ui-title">SOP library unavailable</h1>
      <p className="ui-subtitle mx-auto">We could not load the procedure library. No procedure data was changed.</p>
      <button className="ui-btn ui-btn-primary mx-auto mt-5 h-10 px-5" disabled={retrying} onClick={() => startRetry(reset)} type="button">
        {retrying ? "Trying again…" : "Try again"}
      </button>
    </section>
  );
}
