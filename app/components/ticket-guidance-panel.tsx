import Link from "next/link";

export type TicketGuidanceItem = {
  id: string;
  code: string;
  title: string;
  description: string;
};

export function TicketGuidancePanel({ items }: { items: TicketGuidanceItem[] }) {
  if (items.length === 0) return null;
  return (
    <aside aria-labelledby="ticket-guidance-title" className="ui-panel border-accent/25 p-4">
      <p className="ui-kicker">Knowledge base</p>
      <h2 className="mt-1 text-sm font-semibold" id="ticket-guidance-title">Suggested SOPs</h2>
      <ul className="mt-3 space-y-3">
        {items.map((item) => (
          <li key={item.id}>
            <Link className="group block rounded-xl border border-border p-3 hover:border-accent/40 hover:bg-accent/[0.04]" href={`/sop/${item.id}`}>
              <span className="text-xs font-semibold text-accent">{item.code}</span>
              <span className="mt-1 block text-sm font-semibold group-hover:text-accent">{item.title}</span>
              {item.description ? <span className="mt-1 block text-xs leading-5 text-muted">{item.description}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
