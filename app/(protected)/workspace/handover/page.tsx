import { requireRole } from "../../../../lib/auth/guards";
import {
  listHandoverEligibleTickets,
  listHandoversForWorkspace,
  listIncomingShiftExecutives,
} from "../../../../lib/handover/server/handover-service";
import { getPrismaClient } from "../../../../lib/prisma";
import { HandoverWorkspace } from "../../../components/handover-workspace";

export default async function HandoverPage() {
  const actor = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const prisma = getPrismaClient();
  const [handovers, tickets, recipients] = await Promise.all([
    listHandoversForWorkspace(prisma, { actor }),
    actor.role === "CS_EXECUTIVE"
      ? listHandoverEligibleTickets(prisma, actor.id)
      : Promise.resolve([]),
    actor.role === "CS_EXECUTIVE"
      ? listIncomingShiftExecutives(prisma, { excludeUserId: actor.id })
      : Promise.resolve([]),
  ]);

  return (
    <HandoverWorkspace
      actor={{ id: actor.id, role: actor.role }}
      handovers={handovers.map((handover) => ({
        id: handover.id,
        status: handover.status,
        summary: handover.summary,
        declineReason: handover.declineReason,
        createdAt: handover.createdAt.toISOString(),
        acceptedAt: handover.acceptedAt?.toISOString() ?? null,
        workDate: handover.workDate.toISOString(),
        fromUser: handover.fromUser,
        toUser: handover.toUser,
        shiftName: handover.shift.name,
        tickets: handover.items.map(({ ticket }) => ({
          ...ticket,
          clientDueAt: ticket.clientDueAt?.toISOString() ?? null,
        })),
      }))}
      recipients={recipients}
      tickets={tickets.map((ticket) => ({
        id: ticket.id,
        number: ticket.number,
        subject: ticket.subject,
        status: ticket.status,
        priority: ticket.priority,
        clientDueAt: ticket.clientDueAt?.toISOString() ?? null,
      }))}
    />
  );
}
