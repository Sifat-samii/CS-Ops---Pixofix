import type { PrismaClient } from "../../../generated/prisma/client";

import { planMailboxTicketSerials } from "../domain/ticket-number";

export async function backfillMailboxTicketSerials(prisma: PrismaClient) {
  const tickets = await prisma.ticket.findMany({
    select: {
      id: true,
      createdAt: true,
      mailbox: { select: { address: true } },
    },
  });
  const planned = planMailboxTicketSerials(
    tickets.map((ticket) => ({
      id: ticket.id,
      createdAt: ticket.createdAt,
      mailboxAddress: ticket.mailbox.address,
    })),
  );

  for (const ticket of planned) {
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { number: `TMP-${ticket.id}` },
    });
  }
  for (const ticket of planned) {
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        number: ticket.number,
        workstream: ticket.workstream,
      },
    });
  }

  await restartTicketNumberSequence(
    prisma,
    "ticket_number_support_seq",
    planned.filter((ticket) => ticket.number.startsWith("S-")).length,
  );
  await restartTicketNumberSequence(
    prisma,
    "ticket_number_datadesh_seq",
    planned.filter((ticket) => ticket.number.startsWith("D-")).length,
  );
}

async function restartTicketNumberSequence(
  prisma: PrismaClient,
  sequence: "ticket_number_support_seq" | "ticket_number_datadesh_seq",
  lastIssued: number,
) {
  if (lastIssued < 1) {
    if (sequence === "ticket_number_datadesh_seq") {
      await prisma.$executeRaw`SELECT setval('ticket_number_datadesh_seq', 1, false)`;
    } else {
      await prisma.$executeRaw`SELECT setval('ticket_number_support_seq', 1, false)`;
    }
    return;
  }
  if (sequence === "ticket_number_datadesh_seq") {
    await prisma.$executeRaw`SELECT setval('ticket_number_datadesh_seq', ${lastIssued}, true)`;
  } else {
    await prisma.$executeRaw`SELECT setval('ticket_number_support_seq', ${lastIssued}, true)`;
  }
}
