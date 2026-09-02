import Link from "next/link";

export type TicketGuidanceItem = {
  id: string;
  code: string;
  title: string;
  description: string;
};

export function TicketGuidancePanel({ items }: { items: TicketGuidanceItem[] }) {
  if (items.length === 0) {
    return (
      <p className="px-3 py-3 text-sm text-muted">
        No matching SOPs for this ticket.
      </p>
    );
  }
  return (
    <ul aria-label="Suggested SOPs" className="space-y-2 px-3 py-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            className="group block rounded-lg border border-border p-2.5 hover:border-accent/40 hover:bg-accent/[0.04]"
            href={`/sop/${item.id}`}
          >
            <span className="text-xs font-semibold text-accent">{item.code}</span>
            <span className="mt-0.5 block text-sm font-semibold group-hover:text-accent">
              {item.title}
            </span>
            {item.description ? (
              <span className="mt-1 block text-xs leading-5 text-muted">
                {item.description}
              </span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
