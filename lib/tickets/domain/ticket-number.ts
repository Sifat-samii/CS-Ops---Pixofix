import type { MailboxPurpose } from "./mailbox-purpose";
import { mailboxPurpose } from "./mailbox-purpose";
import type { TicketWorkstream } from "./workstream";
import { workstreamForMailbox } from "./workstream";

const TICKET_NUMBER_PREFIX: Record<MailboxPurpose, "S" | "D"> = {
  CLIENT: "S",
  PORTAL: "D",
};

export function formatTicketNumber(
  sequence: number,
  purpose: MailboxPurpose,
): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error("Ticket sequence must be a positive integer");
  }
  const prefix = TICKET_NUMBER_PREFIX[purpose];
  if (!prefix) {
    throw new Error("Ticket number purpose must be CLIENT or PORTAL");
  }
  return `${prefix}-${sequence}`;
}

export function ticketNumberLabel(number: string): string {
  const trimmed = number.trim();
  if (trimmed.startsWith("#")) {
    return trimmed;
  }
  return `#${trimmed}`;
}

export function planMailboxTicketSerials(
  tickets: ReadonlyArray<{
    id: string;
    createdAt: Date;
    mailboxAddress: string;
  }>,
): ReadonlyArray<{
  id: string;
  number: string;
  workstream: TicketWorkstream;
}> {
  const byPurpose: Record<MailboxPurpose, Array<(typeof tickets)[number]>> = {
    CLIENT: [],
    PORTAL: [],
  };
  for (const ticket of tickets) {
    byPurpose[mailboxPurpose(ticket.mailboxAddress)].push(ticket);
  }
  const planned = new Map<
    string,
    { id: string; number: string; workstream: TicketWorkstream }
  >();
  for (const purpose of ["CLIENT", "PORTAL"] as const) {
    const ordered = [...byPurpose[purpose]].sort((left, right) => {
      const byTime = left.createdAt.getTime() - right.createdAt.getTime();
      if (byTime !== 0) {
        return byTime;
      }
      return left.id.localeCompare(right.id);
    });
    ordered.forEach((ticket, index) => {
      planned.set(ticket.id, {
        id: ticket.id,
        number: formatTicketNumber(index + 1, purpose),
        workstream: workstreamForMailbox(ticket.mailboxAddress),
      });
    });
  }
  return tickets.map((ticket) => planned.get(ticket.id)!);
}
