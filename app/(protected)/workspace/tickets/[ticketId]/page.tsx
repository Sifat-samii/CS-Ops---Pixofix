import { notFound } from "next/navigation";

import { TicketDetailView } from "../../../../components/workspace-pages";
import { requireUser } from "../../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../../lib/prisma";
import { listReplyTemplates } from "../../../../../lib/tickets/server/reply-templates";
import { listTicketPresence } from "../../../../../lib/tickets/server/presence";
import {
  getTicketForUser,
  listRelatedTickets,
} from "../../../../../lib/tickets/server/ticket-service";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  const user = await requireUser();
  const prisma = getPrismaClient();
  const ticket = await getTicketForUser(prisma, ticketId, user).catch(
    () => null,
  );
  if (!ticket) {
    notFound();
  }
  const [related, templates, presence] = await Promise.all([
    listRelatedTickets(prisma, { ticketId, actor: user }),
    listReplyTemplates(prisma, ticket.mailboxId),
    listTicketPresence(prisma, { ticketId, actor: user }),
  ]);
  return (
    <TicketDetailView
      presence={presence.map((row) => row.line)}
      related={related}
      templates={templates.map((template) => ({
        id: template.id,
        title: template.title,
        body: template.body,
      }))}
      ticket={{
        id: ticket.id,
        number: ticket.number,
        subject: ticket.subject,
        customerEmail: ticket.customerEmail,
        clientId: ticket.clientId,
        clientInternalName: ticket.client?.internalName ?? null,
        status: ticket.status,
        priority: ticket.priority,
        category: ticket.category,
        intakeChannel: ticket.intakeChannel,
        actionable: ticket.actionable,
        projectReference: ticket.projectReference,
        clientDueAt: ticket.clientDueAt,
        clientDueLabel: ticket.clientDueLabel,
        mailboxAddress: ticket.mailbox.address,
        messages: ticket.messages,
        statusEvents: ticket.statusEvents,
        attachments: ticket.attachments,
        fileLinks: ticket.fileLinks,
        aiInsights: ticket.aiInsights,
      }}
    />
  );
}
