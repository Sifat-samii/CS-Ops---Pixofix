import { TICKET_STATUSES, type TicketStatus } from "./status";

export type TicketWorkspaceTab = {
  id: string;
  number: string;
  subject: string;
  status: TicketStatus;
  clientName: string | null;
  requesterName: string | null;
  unreadInbound: boolean;
};

function isTicketStatus(value: unknown): value is TicketStatus {
  return (
    typeof value === "string" &&
    (TICKET_STATUSES as readonly string[]).includes(value)
  );
}

function trimmed(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const next = value.trim();
  return next || null;
}

export function ticketTabClientName(input: {
  clientName?: string | null;
}): string | null {
  return trimmed(input.clientName);
}

export function ticketTabRequesterName(input: {
  customerName?: string | null;
  customerEmail?: string | null;
}): string | null {
  return trimmed(input.customerName) ?? trimmed(input.customerEmail);
}

export function ticketTabPartyName(tab: {
  clientName: string | null;
  requesterName: string | null;
}): string | null {
  return tab.clientName ?? tab.requesterName;
}

export function ticketTabFromRow(row: {
  id: string;
  number: string;
  subject: string;
  status: TicketStatus;
  clientName?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  unreadInbound?: boolean;
}): TicketWorkspaceTab {
  return {
    id: row.id,
    number: row.number,
    subject: trimmed(row.subject) ?? row.number,
    status: row.status,
    clientName: ticketTabClientName({ clientName: row.clientName }),
    requesterName: ticketTabRequesterName({
      customerName: row.customerName,
      customerEmail: row.customerEmail,
    }),
    unreadInbound: row.unreadInbound === true,
  };
}

export function parseTicketWorkspaceTabs(raw: unknown): TicketWorkspaceTab[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) {
      return [];
    }
    const id = "id" in entry ? entry.id : null;
    const number = "number" in entry ? entry.number : null;
    const status = "status" in entry ? entry.status : null;
    const subject = trimmed("subject" in entry ? entry.subject : null);
    if (
      typeof id !== "string" ||
      typeof number !== "string" ||
      !isTicketStatus(status) ||
      !subject
    ) {
      return [];
    }
    return [
      {
        id,
        number,
        subject,
        status,
        clientName: ticketTabClientName({
          clientName: "clientName" in entry ? entry.clientName : null,
        }),
        requesterName: ticketTabRequesterName({
          customerName: "requesterName" in entry ? entry.requesterName : null,
        }),
        unreadInbound: "unreadInbound" in entry && entry.unreadInbound === true,
      },
    ];
  });
}

export function upsertTicketWorkspaceTab(
  tabs: readonly TicketWorkspaceTab[],
  next: TicketWorkspaceTab,
): TicketWorkspaceTab[] {
  const index = tabs.findIndex((tab) => tab.id === next.id);
  if (index === -1) {
    return [...tabs, next];
  }
  return tabs.map((tab, position) => (position === index ? next : tab));
}
