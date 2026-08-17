import { notFound } from "next/navigation";

import { TicketDetailView } from "../../../../components/workspace-pages";
import { requireUser } from "../../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../../lib/prisma";
import { getTicketForUser } from "../../../../../lib/tickets/server/ticket-service";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  const user = await requireUser();
  const ticket = await getTicketForUser(
    getPrismaClient(),
    ticketId,
    user,
  ).catch(() => null);
  if (!ticket) {
    notFound();
  }
  return (
    <TicketDetailView
      ticket={{
        id: ticket.id,
        number: ticket.number,
        subject: ticket.subject,
        customerEmail: ticket.customerEmail,
        status: ticket.status,
        priority: ticket.priority,
        messages: ticket.messages,
        statusEvents: ticket.statusEvents,
        attachments: ticket.attachments,
        aiInsights: ticket.aiInsights,
      }}
    />
  );
}
