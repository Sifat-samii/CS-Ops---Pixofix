import { notFound } from "next/navigation";



import { TicketDetailView } from "../../../../components/workspace-pages";

import { requireUser } from "../../../../../lib/auth/guards";

import { getPrismaClient } from "../../../../../lib/prisma";
import { matchProcedures } from "../../../../../lib/sop/server/sop-matcher";

import { needsFirstResponse } from "../../../../../lib/tickets/domain/first-response";

import { customerFirstName } from "../../../../../lib/tickets/domain/template-merge";

import { listReplyTemplates } from "../../../../../lib/tickets/server/reply-templates";

import { listTicketPresence } from "../../../../../lib/tickets/server/presence";

import { listTicketActivity } from "../../../../../lib/tickets/server/ticket-activity";

import {

  getTicketForUser,

  listRelatedTickets,

  markTicketRead,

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

  const [related, templates, presence, activity, guidance] = await Promise.all([

    listRelatedTickets(prisma, { ticketId, actor: user }),

    listReplyTemplates(prisma, ticket.mailboxId),

    listTicketPresence(prisma, { ticketId, actor: user }),

    listTicketActivity(prisma, ticketId),

    matchProcedures(prisma, {

      category: ticket.category,

      clientInternalName: ticket.client?.internalName,

      needsFirstResponse: needsFirstResponse(ticket),

      hasFiles: ticket.attachments.length > 0 || ticket.fileLinks.length > 0,

      hasClientDue: ticket.clientDueAt !== null,

    }),

    markTicketRead(prisma, { userId: user.id, ticketId }),

  ]);

  const mergeContext = {

    ticketNumber: ticket.number,

    customerFirstName: customerFirstName({

      customerName: ticket.customerName,

      customerEmail: ticket.customerEmail,

    }),

    projectReference: ticket.projectReference,

    clientDue:

      ticket.clientDueAt?.toISOString() ?? ticket.clientDueLabel ?? null,

  };

  return (

    <TicketDetailView

      activity={activity}

      guidance={guidance.map((procedure) => ({

        id: procedure.id,

        code: procedure.code,

        title: procedure.title,

        description: procedure.description,

      }))}

      mergeContext={mergeContext}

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

        firstRespondedAt: ticket.firstRespondedAt,

        client: ticket.client,

        aiInsights: ticket.aiInsights.map((insight) => ({

          id: insight.id,

          status: insight.status,

          category: insight.category,

          priority: insight.priority,

          summary: insight.summary,

          suggestedReply: insight.suggestedReply,

        })),

      }}

    />

  );

}
