import type { PrismaClient } from "../../../generated/prisma/client";
import { slaBreachDedupeKey } from "../../notifications/domain/dedupe-keys";
import { notifyUser } from "../../notifications/server/notification-service";
import { CLIENT_SUPPORT_WORKSTREAM } from "../domain/workstream";

export const FIRST_RESPONSE_BREACH = "FIRST_RESPONSE_BREACH";
export const RESOLUTION_BREACH = "RESOLUTION_BREACH";

export const SLA_BREACH_BATCH = 200;

export async function processSlaBreaches(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<number> {
  const candidates = await prisma.ticket.findMany({
    where: {
      actionable: true,
      workstream: CLIENT_SUPPORT_WORKSTREAM,
      status: { not: "CLOSED" },
      OR: [
        {
          firstResponseDueAt: { lt: now },
          firstRespondedAt: null,
          slaEvents: { none: { kind: FIRST_RESPONSE_BREACH } },
        },
        {
          resolutionDueAt: { lt: now },
          resolvedAt: null,
          slaEvents: { none: { kind: RESOLUTION_BREACH } },
        },
      ],
    },
    select: {
      id: true,
      number: true,
      subject: true,
      firstResponseDueAt: true,
      firstRespondedAt: true,
      resolutionDueAt: true,
      resolvedAt: true,
      assignment: { select: { assigneeId: true } },
    },
    orderBy: { firstResponseDueAt: "asc" },
    take: SLA_BREACH_BATCH,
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

  const toCreate: Array<{
    ticketId: string;
    kind: string;
    number: string;
    subject: string;
    assigneeId: string | null;
  }> = [];
  for (const ticket of candidates) {
    if (
      ticket.firstRespondedAt == null &&
      ticket.firstResponseDueAt < now &&
      !existingKeys.has(`${ticket.id}:${FIRST_RESPONSE_BREACH}`)
    ) {
      toCreate.push({
        ticketId: ticket.id,
        kind: FIRST_RESPONSE_BREACH,
        number: ticket.number,
        subject: ticket.subject,
        assigneeId: ticket.assignment?.assigneeId ?? null,
      });
      existingKeys.add(`${ticket.id}:${FIRST_RESPONSE_BREACH}`);
    }
    if (
      ticket.resolvedAt == null &&
      ticket.resolutionDueAt < now &&
      !existingKeys.has(`${ticket.id}:${RESOLUTION_BREACH}`)
    ) {
      toCreate.push({
        ticketId: ticket.id,
        kind: RESOLUTION_BREACH,
        number: ticket.number,
        subject: ticket.subject,
        assigneeId: ticket.assignment?.assigneeId ?? null,
      });
      existingKeys.add(`${ticket.id}:${RESOLUTION_BREACH}`);
    }
  }

  if (toCreate.length === 0) {
    return 0;
  }

  await prisma.slaEvent.createMany({
    data: toCreate.map(({ ticketId, kind }) => ({ ticketId, kind })),
  });

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", accountStatus: "ACTIVE" },
    select: { id: true },
  });

  for (const event of toCreate) {
    const title =
      event.kind === FIRST_RESPONSE_BREACH
        ? "First response SLA breached"
        : "Resolution SLA breached";
    const body = `${event.number}: ${event.subject}`;
    const recipientIds = new Set<string>();
    if (event.assigneeId) {
      recipientIds.add(event.assigneeId);
    }
    for (const admin of admins) {
      recipientIds.add(admin.id);
    }
    for (const userId of recipientIds) {
      await notifyUser(prisma, {
        userId,
        ticketId: event.ticketId,
        title,
        type: "SLA_BREACH",
        body,
        dedupeKey: slaBreachDedupeKey(event.ticketId, userId, event.kind),
        now,
      });
    }
  }

  return toCreate.length;
}
