import type { PrismaClient } from "../../../generated/prisma/client";
import { mailboxPurpose } from "../../tickets/domain/mailbox-purpose";

const TICKET_CATEGORIES = [
  "NEW_ORDER",
  "REVISION",
  "APPROVAL",
  "FEEDBACK",
  "COMMUNICATION",
  "SYSTEM_NOTIFICATION",
  "OOO_BOUNCE",
] as const;

type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export type SupportMetrics = {
  openCount: number;
  resolvedCount: number;
  breachCount: number;
  slaComplianceFirstResponse: number;
  workVsNoiseRatio: number;
  byMailbox: { client: number; portal: number };
  byCategory: Record<TicketCategory, number>;
  byExecutive: Array<{
    userId: string;
    name: string;
    assigned: number;
    avgFirstResponseMs: number;
    breaches: number;
  }>;
};

export async function getSupportMetrics(
  prisma: PrismaClient,
  range: { from: Date; to: Date },
): Promise<SupportMetrics> {
  if (range.from.getTime() > range.to.getTime()) {
    throw new Error("Analytics start must be before the end date.");
  }

  const [tickets, resolvedCount, breachCount] = await Promise.all([
    prisma.ticket.findMany({
      where: { createdAt: { gte: range.from, lte: range.to } },
      select: {
        status: true,
        actionable: true,
        category: true,
        createdAt: true,
        firstResponseDueAt: true,
        firstRespondedAt: true,
        mailbox: { select: { address: true } },
        assignment: {
          select: {
            assignee: { select: { id: true, name: true } },
          },
        },
        slaEvents: {
          where: { createdAt: { gte: range.from, lte: range.to } },
          select: { id: true },
        },
      },
    }),
    prisma.ticket.count({
      where: { resolvedAt: { gte: range.from, lte: range.to } },
    }),
    prisma.slaEvent.count({
      where: { createdAt: { gte: range.from, lte: range.to } },
    }),
  ]);

  const byCategory = Object.fromEntries(
    TICKET_CATEGORIES.map((category) => [category, 0]),
  ) as Record<TicketCategory, number>;
  const byMailbox = { client: 0, portal: 0 };
  const executives = new Map<
    string,
    {
      userId: string;
      name: string;
      assigned: number;
      responseTotalMs: number;
      responseCount: number;
      breaches: number;
    }
  >();

  let openCount = 0;
  let actionableCount = 0;
  let noiseCount = 0;
  let complianceEligible = 0;
  let complianceMet = 0;

  for (const ticket of tickets) {
    if (ticket.status !== "RESOLVED" && ticket.status !== "CLOSED") {
      openCount += 1;
    }
    if (ticket.actionable) {
      actionableCount += 1;
      if (
        ticket.firstResponseDueAt >= range.from &&
        ticket.firstResponseDueAt <= range.to
      ) {
        complianceEligible += 1;
        if (
          ticket.firstRespondedAt &&
          ticket.firstRespondedAt <= ticket.firstResponseDueAt
        ) {
          complianceMet += 1;
        }
      }
    } else {
      noiseCount += 1;
    }

    byCategory[ticket.category] += 1;
    if (mailboxPurpose(ticket.mailbox.address) === "PORTAL") {
      byMailbox.portal += 1;
    } else {
      byMailbox.client += 1;
    }

    const assignee = ticket.assignment?.assignee;
    if (!assignee) continue;
    const row = executives.get(assignee.id) ?? {
      userId: assignee.id,
      name: assignee.name,
      assigned: 0,
      responseTotalMs: 0,
      responseCount: 0,
      breaches: 0,
    };
    row.assigned += 1;
    row.breaches += ticket.slaEvents.length;
    if (ticket.firstRespondedAt) {
      row.responseTotalMs +=
        ticket.firstRespondedAt.getTime() - ticket.createdAt.getTime();
      row.responseCount += 1;
    }
    executives.set(assignee.id, row);
  }

  return {
    openCount,
    resolvedCount,
    breachCount,
    slaComplianceFirstResponse:
      complianceEligible === 0 ? 0 : complianceMet / complianceEligible,
    workVsNoiseRatio:
      noiseCount === 0 ? actionableCount : actionableCount / noiseCount,
    byMailbox,
    byCategory,
    byExecutive: [...executives.values()]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map(({ responseTotalMs, responseCount, ...row }) => ({
        ...row,
        avgFirstResponseMs:
          responseCount === 0 ? 0 : responseTotalMs / responseCount,
      })),
  };
}
