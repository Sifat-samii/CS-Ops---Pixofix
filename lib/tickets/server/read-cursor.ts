import type { PrismaClient } from "../../../generated/prisma/client";

export async function markTicketRead(
  prisma: PrismaClient,
  input: { userId: string; ticketId: string; now?: Date },
) {
  const now = input.now ?? new Date();
  return prisma.ticketReadCursor.upsert({
    where: {
      userId_ticketId: {
        userId: input.userId,
        ticketId: input.ticketId,
      },
    },
    create: {
      userId: input.userId,
      ticketId: input.ticketId,
      lastReadAt: now,
    },
    update: { lastReadAt: now },
  });
}

export async function listReadCursorsForTickets(
  prisma: PrismaClient,
  input: { userId: string; ticketIds: string[] },
) {
  if (input.ticketIds.length === 0) {
    return new Map<string, Date>();
  }
  const rows = await prisma.ticketReadCursor.findMany({
    where: {
      userId: input.userId,
      ticketId: { in: input.ticketIds },
    },
    select: { ticketId: true, lastReadAt: true },
  });
  return new Map(rows.map((row) => [row.ticketId, row.lastReadAt]));
}
