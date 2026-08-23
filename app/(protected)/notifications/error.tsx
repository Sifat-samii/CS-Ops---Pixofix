"use client";

import { useEffect } from "react";

export default function NotificationsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="ui-panel space-y-3 p-6">
      <h1 className="text-base font-semibold">Could not load notifications</h1>
      <p className="text-sm text-muted">
        Something went wrong while loading your alerts. Try again.
      </p>
      <button className="ui-btn-primary" onClick={reset} type="button">
        Try again
      </button>
    </section>
  );
}
