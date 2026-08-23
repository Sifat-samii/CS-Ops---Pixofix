import type { PrismaClient } from "../../../generated/prisma/client";

export type TicketActivityItem = {
  id: string;
  at: Date;
  kind:
    | "STATUS"
    | "ASSIGNMENT"
    | "TRIAGE"
    | "AI_TRIAGE"
    | "FIRST_RESPONSE";
  title: string;
  detail: string | null;
};

const ACTIVITY_ACTIONS = [
  "TICKET_ASSIGNED",
  "TICKET_TRIAGE_UPDATED",
  "AI_TRIAGE_APPLIED",
  "TICKET_PRIORITY_UPDATED",
  "TICKET_HANDED_OVER",
] as const;

function ticketIdFromDetails(details: unknown, ticketId: string): boolean {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return false;
  }
  return (details as Record<string, unknown>).ticketId === ticketId;
}

export async function listTicketActivity(
  prisma: PrismaClient,
  ticketId: string,
): Promise<TicketActivityItem[]> {
  const [statusEvents, auditLogs, ticket] = await Promise.all([
    prisma.ticketStatusEvent.findMany({
      where: { ticketId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { action: { in: [...ACTIVITY_ACTIONS] } },
      orderBy: { timestamp: "asc" },
    }),
    prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { firstRespondedAt: true },
    }),
  ]);

  const items: TicketActivityItem[] = [];

  for (const event of statusEvents) {
    items.push({
      id: `status:${event.id}`,
      at: event.createdAt,
      kind: "STATUS",
      title: `Status → ${event.toStatus.replaceAll("_", " ")}`,
      detail: event.reason,
    });
  }

  for (const log of auditLogs) {
    if (!ticketIdFromDetails(log.details, ticketId)) {
      continue;
    }
    if (log.action === "TICKET_ASSIGNED") {
      const details = log.details as Record<string, unknown>;
      items.push({
        id: `assign:${log.id}`,
        at: log.timestamp,
        kind: "ASSIGNMENT",
        title: "Ticket assigned",
        detail:
          typeof details.source === "string"
            ? `Source: ${details.source}`
            : null,
      });
      continue;
    }
    if (log.action === "TICKET_HANDED_OVER") {
      items.push({
        id: `handover:${log.id}`,
        at: log.timestamp,
        kind: "ASSIGNMENT",
        title: "Handover accepted",
        detail: null,
      });
      continue;
    }
    if (log.action === "TICKET_TRIAGE_UPDATED") {
      items.push({
        id: `triage:${log.id}`,
        at: log.timestamp,
        kind: "TRIAGE",
        title: "Triage updated",
        detail: null,
      });
      continue;
    }
    if (log.action === "AI_TRIAGE_APPLIED") {
      items.push({
        id: `ai:${log.id}`,
        at: log.timestamp,
        kind: "AI_TRIAGE",
        title: "AI triage applied",
        detail: null,
      });
    }
  }

  if (ticket?.firstRespondedAt) {
    items.push({
      id: `first-response:${ticketId}`,
      at: ticket.firstRespondedAt,
      kind: "FIRST_RESPONSE",
      title: "First response sent",
      detail: null,
    });
  }

  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}
