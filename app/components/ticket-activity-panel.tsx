"use client";

import type { TicketActivityItem } from "../../lib/tickets/server/ticket-activity";

export function TicketActivityPanel({
  items,
}: {
  items: TicketActivityItem[];
}) {
  if (items.length === 0) {
    return (
      <p className="px-3 py-3 text-sm text-muted">No activity recorded yet.</p>
    );
  }

  return (
    <ol className="space-y-3 px-3 py-3 text-sm">
      {items.map((item) => (
        <li className="border-l-2 border-border pl-3" key={item.id}>
          <p className="font-medium">{item.title}</p>
          <p className="text-xs text-muted">{formatActivityAt(item.at)}</p>
          {item.detail ? (
            <p className="mt-1 text-muted">{item.detail}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function formatActivityAt(at: Date | string) {
  return new Date(at).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
