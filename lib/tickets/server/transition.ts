import type { Prisma } from "../../../generated/prisma/client";
import { applySlaStatusChange } from "../domain/sla";
import { assertTransition, type TicketStatus } from "../domain/status";

export async function transitionTicket(
  transaction: Prisma.TransactionClient,
  input: {
    ticketId: string;
    actorId?: string;
    toStatus: TicketStatus;
    reason: string;
  },
) {
  const ticket = await transaction.ticket.findUniqueOrThrow({
    where: { id: input.ticketId },
  });
  assertTransition(ticket.status, input.toStatus);
  const now = new Date();
  const clock = applySlaStatusChange(
    {
      firstResponseDueAt: ticket.firstResponseDueAt,
      resolutionDueAt: ticket.resolutionDueAt,
      firstRespondedAt: ticket.firstRespondedAt,
      resolvedAt: ticket.resolvedAt,
      pausedAt: ticket.slaPausedAt,
      pausedMs: ticket.slaPausedMs,
    },
    ticket.status,
    input.toStatus,
    now,
  );

  await transaction.ticket.update({
    where: { id: ticket.id },
    data: {
      status: input.toStatus,
      firstResponseDueAt: clock.firstResponseDueAt,
      resolutionDueAt: clock.resolutionDueAt,
      firstRespondedAt: clock.firstRespondedAt,
      resolvedAt: clock.resolvedAt,
      slaPausedAt: clock.pausedAt,
      slaPausedMs: clock.pausedMs,
    },
  });
  await transaction.ticketStatusEvent.create({
    data: {
      ticketId: ticket.id,
      actorId: input.actorId,
      fromStatus: ticket.status,
      toStatus: input.toStatus,
      reason: input.reason,
    },
  });
  return transaction.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
}
