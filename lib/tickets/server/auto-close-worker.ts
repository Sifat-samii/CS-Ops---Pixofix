import type { PrismaClient } from "../../../generated/prisma/client";
import {
  AUTO_CLOSE_REASON,
  AUTO_CLOSE_RESOLVED_AFTER_MS,
} from "../domain/follow-up";
import { transitionTicket } from "./transition";

export const AUTO_CLOSE_BATCH = 100;

export async function closeResolvedTickets(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - AUTO_CLOSE_RESOLVED_AFTER_MS);
  const candidates = await prisma.ticket.findMany({
    where: {
      status: "RESOLVED",
      resolvedAt: { lte: cutoff },
    },
    select: { id: true },
    orderBy: { resolvedAt: "asc" },
    take: AUTO_CLOSE_BATCH,
  });

  let closed = 0;
  for (const ticket of candidates) {
    const didClose = await prisma.$transaction(async (transaction) => {
      const fresh = await transaction.ticket.findUnique({
        where: { id: ticket.id },
        select: { id: true, status: true },
      });
      if (!fresh || fresh.status !== "RESOLVED") {
        return false;
      }
      await transitionTicket(transaction, {
        ticketId: fresh.id,
        toStatus: "CLOSED",
        reason: AUTO_CLOSE_REASON,
      });
      return true;
    });
    if (didClose) {
      closed += 1;
    }
  }
  return closed;
}
