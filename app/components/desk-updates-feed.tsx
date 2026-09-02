import {
  AlertTriangle,
  ArrowRightLeft,
  AtSign,
  Bell,
  MailOpen,
  Ticket as TicketIcon,
  UserRoundCheck,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { DeskUpdate } from "../../lib/tickets/server/dashboard";

const ICONS: Record<DeskUpdate["type"], ReactNode> = {
  ASSIGNMENT: <UserRoundCheck aria-hidden size={14} />,
  CUSTOMER_REPLY: <MailOpen aria-hidden size={14} />,
  SLA_BREACH: <AlertTriangle aria-hidden size={14} />,
  MENTION: <AtSign aria-hidden size={14} />,
  HANDOVER: <ArrowRightLeft aria-hidden size={14} />,
  PROFILE_EDIT_REQUEST: <UserRoundCheck aria-hidden size={14} />,
  TICKET_UPDATE: <TicketIcon aria-hidden size={14} />,
  SYSTEM: <Bell aria-hidden size={14} />,
};

const TONES: Record<DeskUpdate["type"], string> = {
  ASSIGNMENT: "bg-accent/12 text-accent",
  CUSTOMER_REPLY: "bg-success/12 text-success",
  SLA_BREACH: "bg-danger/12 text-danger",
  MENTION: "bg-accent/12 text-accent",
  HANDOVER: "bg-warning/12 text-warning",
  PROFILE_EDIT_REQUEST: "bg-accent/12 text-accent",
  TICKET_UPDATE: "bg-warning/12 text-warning",
  SYSTEM: "bg-white/[0.05] text-muted",
};

export function DeskUpdatesFeed({ updates }: { updates: DeskUpdate[] }) {
  return (
    <section
      aria-label="Updates to your tickets"
      className="ui-panel h-fit overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <p className="ui-kicker">Activity</p>
          <h2 className="mt-1 text-sm font-semibold">Updates to your tickets</h2>
        </div>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
          <Bell aria-hidden size={15} />
        </span>
      </div>

      {updates.length === 0 ? (
        <p className="px-4 py-6 text-sm leading-6 text-muted">
          No updates yet. Assignments, customer replies, and SLA breaches will
          appear here.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {updates.map((update) => (
            <li key={update.id}>
              <UpdateBody update={update} />
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-border p-3">
        <Link className="ui-btn w-full" href="/notifications">
          View all notifications
        </Link>
      </div>
    </section>
  );
}

function UpdateBody({ update }: { update: DeskUpdate }) {
  const content = (
    <div className="flex gap-3 px-4 py-3">
      <span
        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${TONES[update.type]}`}
      >
        {ICONS[update.type]}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-[13px] font-medium text-text-primary">
            {update.title}
          </p>
          {update.readAt ? null : (
            <span
              aria-label="Unread"
              className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
            />
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted">
          {update.body}
        </p>
        <p className="mt-1 text-[11px] text-muted">
          {formatUpdateTime(update.createdAt)}
        </p>
      </div>
    </div>
  );

  if (!update.ticketId) {
    return content;
  }
  return (
    <Link
      className="block transition-colors hover:bg-accent/[0.03]"
      href={`/workspace/tickets/${update.ticketId}`}
    >
      {content}
    </Link>
  );
}

function formatUpdateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}
