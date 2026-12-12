import type { PrismaClient } from "../../../generated/prisma/client";
import type { TicketActor } from "./ticket-service";
import {
  formatPresenceLine,
  isFreshPresence,
  type PresenceState,
} from "../domain/presence";
import { assertTicketViewAccess } from "./ticket-service";

export type PresenceRow = {
  userId: string;
  name: string;
  state: PresenceState;
};

export async function heartbeatTicketPresence(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    state: PresenceState;
    now?: Date;
  },
): Promise<void> {
  await assertTicketViewAccess(prisma, input.ticketId, input.actor);
  const now = input.now ?? new Date();
  await prisma.ticketPresence.upsert({
    where: {
      ticketId_userId: {
        ticketId: input.ticketId,
        userId: input.actor.id,
      },
    },
    create: {
      ticketId: input.ticketId,
      userId: input.actor.id,
      state: input.state,
      updatedAt: now,
    },
    update: {
      state: input.state,
      updatedAt: now,
    },
  });
}

export async function listTicketPresence(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor; now?: Date },
): Promise<Array<PresenceRow & { line: string }>> {
  await assertTicketViewAccess(prisma, input.ticketId, input.actor);
  const now = input.now ?? new Date();
  const rows = await prisma.ticketPresence.findMany({
    where: {
      ticketId: input.ticketId,
      userId: { not: input.actor.id },
    },
    include: { user: { select: { id: true, name: true } } },
  });
  return rows
    .filter((row) => isFreshPresence(row.updatedAt, now))
    .map((row) => ({
      userId: row.user.id,
      name: row.user.name,
      state: row.state,
      line: formatPresenceLine({ name: row.user.name, state: row.state }),
    }));
}
