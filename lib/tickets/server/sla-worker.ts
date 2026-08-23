import type { PrismaClient } from "../../../generated/prisma/client";

export const FIRST_RESPONSE_BREACH = "FIRST_RESPONSE_BREACH";
export const RESOLUTION_BREACH = "RESOLUTION_BREACH";

export async function processSlaBreaches(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<number> {
  const candidates = await prisma.ticket.findMany({
    where: {
      actionable: true,
      status: { not: "CLOSED" },
      OR: [
        {
          firstResponseDueAt: { lt: now },
          firstRespondedAt: null,
        },
        {
          resolutionDueAt: { lt: now },
          resolvedAt: null,
        },
      ],
    },
    select: {
      id: true,
      firstResponseDueAt: true,
      firstRespondedAt: true,
      resolutionDueAt: true,
      resolvedAt: true,
    },
  });

  if (candidates.length === 0) {
    return 0;
  }

  const ticketIds = candidates.map((ticket) => ticket.id);
  const existing = await prisma.slaEvent.findMany({
    where: {
      ticketId: { in: ticketIds },
      kind: { in: [FIRST_RESPONSE_BREACH, RESOLUTION_BREACH] },
    },
    select: { ticketId: true, kind: true },
  });
  const existingKeys = new Set(
    existing.map((event) => `${event.ticketId}:${event.kind}`),
  );

  const toCreate: Array<{ ticketId: string; kind: string }> = [];
  for (const ticket of candidates) {
    if (
      ticket.firstRespondedAt == null &&
      ticket.firstResponseDueAt < now &&
      !existingKeys.has(`${ticket.id}:${FIRST_RESPONSE_BREACH}`)
    ) {
      toCreate.push({ ticketId: ticket.id, kind: FIRST_RESPONSE_BREACH });
      existingKeys.add(`${ticket.id}:${FIRST_RESPONSE_BREACH}`);
    }
    if (
      ticket.resolvedAt == null &&
      ticket.resolutionDueAt < now &&
      !existingKeys.has(`${ticket.id}:${RESOLUTION_BREACH}`)
    ) {
      toCreate.push({ ticketId: ticket.id, kind: RESOLUTION_BREACH });
      existingKeys.add(`${ticket.id}:${RESOLUTION_BREACH}`);
    }
  }

  if (toCreate.length === 0) {
    return 0;
  }

  await prisma.slaEvent.createMany({ data: toCreate });
  return toCreate.length;
}
