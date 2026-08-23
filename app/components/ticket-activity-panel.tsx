"use client";

import type { TicketActivityItem } from "../../lib/tickets/server/ticket-activity";

export function TicketActivityPanel({
  items,
}: {
  items: TicketActivityItem[];
}) {
  if (items.length === 0) {
    return (
      <div className="ui-panel p-4">
        <h2 className="text-sm font-semibold">Activity</h2>
        <p className="mt-3 text-sm text-muted">No activity recorded yet.</p>
      </div>
    );
  }

  return (
    <details className="ui-panel p-4">
      <summary className="cursor-pointer text-sm font-semibold">
        Activity ({items.length})
      </summary>
      <ol className="mt-3 space-y-3 text-sm">
        {items.map((item) => (
          <li className="border-l-2 border-white/10 pl-3" key={item.id}>
            <p className="font-medium">{item.title}</p>
            <p className="text-xs text-muted">{formatActivityAt(item.at)}</p>
            {item.detail ? (
              <p className="mt-1 text-muted">{item.detail}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </details>
  );
}

function formatActivityAt(at: Date) {
  return at.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
