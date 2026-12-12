import type { PrismaClient } from "../../../generated/prisma/client";

import type { AuthenticatedUser } from "../../auth/guards";
import { getClient, type ClientRecord } from "../../clients/server/client-service";
import { isOutboundEmailEnabled } from "../../gmail/outbound-gate";
import { matchProcedures } from "../../sop/server/sop-matcher";
import { replyAllCc } from "../domain/conversation-cc";
import { needsFirstResponse } from "../domain/first-response";
import { interactionHistoryPreview } from "../domain/interaction-history";
import { ticketPresenceView } from "../domain/presence";
import { customerFirstName, type TemplateMergeContext } from "../domain/template-merge";
import type { IntakeChannel, TicketCategory } from "../domain/category";
import type { TicketPriority } from "../domain/priority";
import type { TicketStatus } from "../domain/status";
import type { EmailAttachmentMetadata, TicketEmailResources } from "../domain/email-resource-types";
import { buildTicketEmailResources } from "./ticket-resources";
import { listReplyTemplates } from "./reply-templates";
import { listTicketPresence, type PresenceRow } from "./presence";
import { listTicketActivity, type TicketActivityItem } from "./ticket-activity";
import {
  actorMayWorkTicket,
  getTicketForUser,
  listCustomerTicketHistory,
  listRelatedTickets,
  listTicketFollowerState,
  markTicketRead,
} from "./ticket-service";

type FollowerPerson = { id: string; name: string; employeeId: string };

export type TicketDetailTicket = {
  id: string;
  number: string;
  subject: string;
  customerEmail: string;
  customerName: string | null;
  createdAt: Date;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  intakeChannel: IntakeChannel;
  actionable: boolean;
  projectReference: string | null;
  clientDueAt: Date | null;
  clientDueLabel: string | null;
  mailboxAddress: string;
  gmailThreadId: string;
  tags: string[];
  messages: Array<{
    id: string;
    direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
    delivery: "SENT" | "HELD";
    fromAddress: string;
    toAddresses: string[];
    ccAddresses: string[];
    subject: string;
    textBody: string;
    sentAt: Date;
    createdBy: { name: string; designation: string } | null;
    attachments: Array<{
      id: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      scanStatus: string;
    }>;
  }>;
  statusEvents: Array<{ id: string; toStatus: TicketStatus; reason: string }>;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    scanStatus: string;
  }>;
  fileLinks: Array<{
    id: string;
    url: string;
    host: string;
    provider: string;
  }>;
  aiInsights: Array<{
    id: string;
    status: string;
    category: string | null;
    priority: TicketPriority | null;
    summary: string | null;
    suggestedReply: string | null;
  }>;
  firstRespondedAt: Date | null;
  client?: { id: string; internalName: string } | null;
  assignee: { id: string; name: string } | null;
  followUpOf: { id: string; number: string } | null;
  followUps: Array<{ id: string; number: string }>;
};

export type TicketDetailWorkspace = {
  resources: TicketEmailResources;
  activity: TicketActivityItem[];
  actorDesignation: string;
  actorId: string;
  actorName: string;
  agents: Array<{ id: string; name: string; employeeId: string }>;
  canAssign: boolean;
  canWork: boolean;
  client: {
    id: string;
    internalName: string;
    companyName: string | null;
    timeZone: string | null;
    notes: string | null;
    contacts: Array<{
      id: string;
      name: string | null;
      email: string | null;
      kind: string;
    }>;
  } | null;
  followerCandidates: FollowerPerson[];
  followers: FollowerPerson[];
  guidance: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
  }>;
  history: Array<{
    id: string;
    number: string;
    subject: string;
    status: TicketStatus;
    createdAt: Date;
    preview: string;
  }>;
  initialCc: string[];
  mergeContext: TemplateMergeContext;
  outboundEmailEnabled: boolean;
  presence: { lines: string[]; replyBlocked: boolean };
  related: Array<{ id: string; number: string; subject: string }>;
  templates: Array<{ id: string; title: string; body: string }>;
  ticket: TicketDetailTicket;
};

type DetailActor = Pick<
  AuthenticatedUser,
  "id" | "name" | "designation" | "employeeId" | "role"
>;

type TicketDetailSource = {
  id: string;
  number: string;
  subject: string;
  customerEmail: string;
  customerName: string | null;
  createdAt: Date;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  intakeChannel: IntakeChannel;
  actionable: boolean;
  projectReference: string | null;
  clientDueAt: Date | null;
  clientDueLabel: string | null;
  gmailThreadId: string;
  tags: string[];
  mailbox: { address: string };
  messages: Array<Omit<TicketDetailTicket["messages"][number], "attachments"> & { htmlBody?: string | null; attachments: Array<TicketDetailTicket["messages"][number]["attachments"][number] & Partial<EmailAttachmentMetadata>> }>;
  statusEvents: TicketDetailTicket["statusEvents"];
  attachments: Array<TicketDetailTicket["attachments"][number] & Partial<EmailAttachmentMetadata> & { messageId?: string | null }>;
  fileLinks: TicketDetailTicket["fileLinks"];
  aiInsights: TicketDetailTicket["aiInsights"];
  firstRespondedAt: Date | null;
  client?: { id: string; internalName: string } | null;
  assignment: {
    assigneeId: string;
    assignee: { id: string; name: string; employeeId: string };
  } | null;
  followUpOf: { id: string; number: string } | null;
  followUps: Array<{ id: string; number: string }>;
};

type DetailTicket = TicketDetailSource;

export function toTicketDetailWorkspace(input: {
  user: DetailActor;
  ticket: DetailTicket;
  related: Array<{ id: string; number: string; subject: string }>;
  templates: Array<{ id: string; title: string; body: string }>;
  presence: Array<Pick<PresenceRow, "name" | "state">>;
  activity: TicketActivityItem[];
  guidance: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
  }>;
  history: Array<{
    id: string;
    number: string;
    subject: string;
    status: TicketStatus;
    createdAt: Date;
    messages?: Array<{ textBody: string }>;
  }>;
  client: ClientRecord | null;
  followerState: {
    candidates: FollowerPerson[];
    extras: Array<{ user: FollowerPerson }>;
  };
  executives: Array<{ id: string; name: string; employeeId: string }>;
  outboundEmailEnabled?: boolean;
}): TicketDetailWorkspace {
  const { user, ticket } = input;
  const agents = [
    ...(user.role === "ADMIN"
      ? [{ id: user.id, name: user.name, employeeId: user.employeeId }]
      : []),
    ...input.executives.filter((row) => row.id !== user.id),
  ];
  if (
    ticket.assignment &&
    !agents.some((agent) => agent.id === ticket.assignment?.assignee.id)
  ) {
    agents.unshift({
      id: ticket.assignment.assignee.id,
      name: ticket.assignment.assignee.name,
      employeeId: ticket.assignment.assignee.employeeId,
    });
  }

  const lastInbound = [...ticket.messages]
    .reverse()
    .find((message) => message.direction === "INBOUND");
  const resources = buildTicketEmailResources(ticket);
  const visibleEmailFiles = new Set([...resources.client.files, ...resources.ours.files].map((file) => file.id));

  return {
    resources,
    activity: input.activity,
    actorDesignation: user.designation,
    actorId: user.id,
    actorName: user.name,
    agents,
    canAssign: user.role === "ADMIN",
    canWork: actorMayWorkTicket(user, ticket),
    client: input.client
      ? {
          id: input.client.id,
          internalName: input.client.internalName,
          companyName: input.client.companyName,
          timeZone: input.client.timeZone,
          notes: input.client.notes,
          contacts: input.client.contacts.map((contact) => ({
            id: contact.id,
            name: contact.name,
            email: contact.email,
            kind: contact.kind,
          })),
        }
      : null,
    followerCandidates: input.followerState.candidates,
    followers: input.followerState.extras.map((row) => ({
      id: row.user.id,
      name: row.user.name,
      employeeId: row.user.employeeId,
    })),
    guidance: input.guidance.map((procedure) => ({
      id: procedure.id,
      code: procedure.code,
      title: procedure.title,
      description: procedure.description,
    })),
    history: input.history.map((item) => ({
      id: item.id,
      number: item.number,
      subject: item.subject,
      status: item.status,
      createdAt: item.createdAt,
      preview: interactionHistoryPreview(item.messages?.[0]?.textBody ?? ""),
    })),
    initialCc: replyAllCc({
      mailboxAddress: ticket.mailbox.address,
      customerEmail: ticket.customerEmail,
      toAddresses: lastInbound?.toAddresses ?? [],
      ccAddresses: lastInbound?.ccAddresses ?? [],
    }),
    mergeContext: {
      ticketNumber: ticket.number,
      customerFirstName: customerFirstName({
        customerName: ticket.customerName,
        customerEmail: ticket.customerEmail,
      }),
      projectReference: ticket.projectReference,
      clientDue:
        ticket.clientDueAt?.toISOString() ?? ticket.clientDueLabel ?? null,
    },
    outboundEmailEnabled: input.outboundEmailEnabled ?? false,
    presence: ticketPresenceView(input.presence),
    related: input.related,
    templates: input.templates.map((template) => ({
      id: template.id,
      title: template.title,
      body: template.body,
    })),
    ticket: {
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      customerEmail: ticket.customerEmail,
      customerName: ticket.customerName,
      createdAt: ticket.createdAt,
      status: ticket.status,
      priority: ticket.priority,
      category: ticket.category,
      intakeChannel: ticket.intakeChannel,
      actionable: ticket.actionable,
      projectReference: ticket.projectReference,
      clientDueAt: ticket.clientDueAt,
      clientDueLabel: ticket.clientDueLabel,
      mailboxAddress: ticket.mailbox.address,
      gmailThreadId: ticket.gmailThreadId,
      tags: ticket.tags,
      messages: ticket.messages.map((message) => ({
        id: message.id,
        direction: message.direction,
        delivery: message.delivery,
        fromAddress: message.fromAddress,
        toAddresses: message.toAddresses,
        ccAddresses: message.ccAddresses,
        subject: message.subject,
        textBody: message.textBody,
        sentAt: message.sentAt,
        createdBy: message.createdBy
          ? {
              name: message.createdBy.name,
              designation: message.createdBy.designation,
            }
          : null,
        attachments: message.attachments.filter((attachment) => message.direction === "INTERNAL" || visibleEmailFiles.has(attachment.id)).map((attachment) => ({
          id: attachment.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          scanStatus: attachment.scanStatus,
        })),
      })),
      statusEvents: ticket.statusEvents,
      attachments: ticket.attachments,
      fileLinks: ticket.fileLinks,
      firstRespondedAt: ticket.firstRespondedAt,
      client: ticket.client,
      assignee: ticket.assignment
        ? {
            id: ticket.assignment.assignee.id,
            name: ticket.assignment.assignee.name,
          }
        : null,
      followUpOf: ticket.followUpOf,
      followUps: ticket.followUps,
      aiInsights: ticket.aiInsights.map((insight) => ({
        id: insight.id,
        status: insight.status,
        category: insight.category,
        priority: insight.priority,
        summary: insight.summary,
        suggestedReply: insight.suggestedReply,
      })),
    },
  };
}

export async function loadTicketDetailWorkspace(
  prisma: PrismaClient,
  ticketId: string,
  user: DetailActor,
): Promise<TicketDetailWorkspace> {
  const ticket = await getTicketForUser(prisma, ticketId, user);
  const [related, templates, presence, activity, guidance, history, client, followerState, executives] =
    await Promise.all([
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
      listCustomerTicketHistory(prisma, {
        actor: user,
        clientId: ticket.clientId,
        customerEmail: ticket.customerEmail,
      }),
      ticket.clientId
        ? getClient(prisma, ticket.clientId).catch(() => null)
        : Promise.resolve(null),
      listTicketFollowerState(prisma, ticket.id),
      prisma.user.findMany({
        where: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
        select: { id: true, name: true, employeeId: true },
        orderBy: { name: "asc" },
      }),
      markTicketRead(prisma, { userId: user.id, ticketId }),
    ]);

  return toTicketDetailWorkspace({
    user,
    ticket,
    related,
    templates,
    presence,
    activity,
    guidance,
    history,
    client,
    followerState,
    executives,
    outboundEmailEnabled: isOutboundEmailEnabled(),
  });
}
