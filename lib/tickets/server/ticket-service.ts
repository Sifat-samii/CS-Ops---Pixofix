import type { Prisma, PrismaClient, Ticket } from "../../../generated/prisma/client";
import { randomUUID } from "node:crypto";
import type { AppRole } from "../../auth/authorization";
import {
  getExcludedSenders,
  isExcludedSender,
} from "../../settings/excluded-senders";
import {
  inboundDedupeKey,
  reopenDedupeKey,
} from "../../notifications/domain/dedupe-keys";
import { notifyUser } from "../../notifications/server/notification-service";
import { mapAiCategoryToTicketCategory } from "../domain/ai-category-map";
import { classifyInboundEmail } from "../domain/classify";
import type { IntakeChannel, TicketCategory } from "../domain/category";
import { extractFileLinks } from "../domain/extract-assets";
import { extractClientDue } from "../domain/extract-due";
import { extractProjectReference } from "../domain/extract-reference";
import { DEFAULT_SLA_POLICIES, type TicketPriority } from "../domain/priority";
import {
  applySlaStatusChange,
  createSlaClock,
  recordFirstResponse,
} from "../domain/sla";
import {
  assertTransition,
  statusAfterCustomerReply,
  type TicketStatus,
} from "../domain/status";
import { formatTicketNumber } from "../domain/ticket-number";
import { parseTicketNumberFromSubject } from "../domain/subject-ticket-match";
import { ensureSlaPolicies } from "./sla-policies";
import {
  assignTicket as assignTicketToExecutive,
  createTicketAssignment,
} from "./assignment-service";

export type TicketActor = {
  id: string;
  role: AppRole;
};

export type InboundEmailInput = {
  mailboxId: string;
  gmailThreadId: string;
  gmailMessageId: string;
  subject: string;
  customerEmail: string;
  customerName?: string;
  fromAddress: string;
  toAddresses: string[];
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  referencesHeader?: string;
  sentAt: Date;
  priority?: TicketPriority;
  autoSubmitted?: string;
};

export type TicketListView = "all" | "unassigned" | "mine";

export type TicketListFilter = {
  status?: TicketStatus;
  search?: string;
  mailboxId?: string;
  actionable?: boolean;
  view?: TicketListView;
  category?: TicketCategory;
  take?: number;
  cursor?: string;
};

export class InboundEmailSkippedError extends Error {
  constructor() {
    super("Inbound email skipped");
    this.name = "InboundEmailSkippedError";
  }
}

export async function ingestInboundEmail(
  prisma: PrismaClient,
  input: InboundEmailInput,
) {
  return prisma.$transaction(async (transaction) => {
    const existingMessage = await transaction.ticketMessage.findFirst({
      where: {
        gmailMessageId: input.gmailMessageId,
        ticket: { mailboxId: input.mailboxId },
      },
      include: { ticket: true },
    });
    if (existingMessage) {
      return {
        ticket: existingMessage.ticket,
        created: false as const,
        messageCreated: false as const,
      };
    }

    const mailbox = await transaction.emailMailbox.findUniqueOrThrow({
      where: { id: input.mailboxId },
    });
    const excludedSenders = await getExcludedSenders(transaction);
    if (isExcludedSender(input.fromAddress, excludedSenders)) {
      throw new InboundEmailSkippedError();
    }
    const triage = triageInbound(mailbox.address, input, excludedSenders);

    const existingTicket = await transaction.ticket.findUnique({
      where: {
        mailboxId_gmailThreadId: {
          mailboxId: input.mailboxId,
          gmailThreadId: input.gmailThreadId,
        },
      },
    });

    if (existingTicket) {
      return appendInboundToExistingTicket(transaction, {
        existingTicket,
        input,
        triage,
      });
    }

    const subjectTicketNumber = parseTicketNumberFromSubject(input.subject);
    if (subjectTicketNumber) {
      const subjectMatchedTicket = await transaction.ticket.findFirst({
        where: {
          mailboxId: input.mailboxId,
          number: subjectTicketNumber,
        },
      });
      if (subjectMatchedTicket) {
        await logThreadIdMismatchAudit(transaction, {
          ticketId: subjectMatchedTicket.id,
          input,
          matchedTicketNumber: subjectTicketNumber,
        });
        return appendInboundToExistingTicket(transaction, {
          existingTicket: subjectMatchedTicket,
          input,
          triage,
        });
      }
    }

    const priority = input.priority ?? "MEDIUM";
    await ensureSlaPolicies(transaction);
    const policy = await transaction.slaPolicy.findUniqueOrThrow({
      where: { priority },
    });
    const clock = createSlaClock(priority, input.sentAt, {
      ...DEFAULT_SLA_POLICIES,
      [priority]: {
        firstResponseMinutes: policy.firstResponseMinutes,
        resolutionMinutes: policy.resolutionMinutes,
      },
    });
    const sequence = await nextTicketSequence(transaction);
    const matchedContact = await transaction.clientContact.findFirst({
      where: {
        email: { equals: input.customerEmail, mode: "insensitive" },
      },
      select: { clientId: true },
    });
    const ticket = await transaction.ticket.create({
      data: {
        number: formatTicketNumber(sequence),
        mailboxId: input.mailboxId,
        gmailThreadId: input.gmailThreadId,
        subject: input.subject,
        customerEmail: input.customerEmail,
        customerName: input.customerName,
        status: "NEW",
        priority,
        slaPolicyId: policy.id,
        firstResponseDueAt: clock.firstResponseDueAt,
        resolutionDueAt: clock.resolutionDueAt,
        category: triage.classified.category,
        intakeChannel: triage.classified.intakeChannel,
        actionable: triage.classified.actionable,
        projectReference: triage.projectReference,
        clientDueAt: triage.due.clientDueAt,
        clientDueLabel: triage.due.clientDueLabel,
        clientId: matchedContact?.clientId,
        messages: {
          create: {
            gmailMessageId: input.gmailMessageId,
            direction: "INBOUND",
            fromAddress: input.fromAddress,
            toAddresses: input.toAddresses,
            subject: input.subject,
            textBody: input.textBody,
            htmlBody: input.htmlBody,
            inReplyTo: input.inReplyTo,
            referencesHeader: input.referencesHeader,
            sentAt: input.sentAt,
          },
        },
        statusEvents: {
          create: {
            toStatus: "NEW",
            reason: "Created from inbound support email",
          },
        },
        fileLinks: {
          create: triage.fileLinks,
        },
      },
    });
    if (!triage.classified.actionable) {
      await transitionTicket(transaction, {
        ticketId: ticket.id,
        toStatus: "CLOSED",
        reason: "Auto-closed: not actionable",
      });
    }
    return {
      ticket: await transaction.ticket.findUniqueOrThrow({
        where: { id: ticket.id },
      }),
      created: true as const,
      messageCreated: true as const,
    };
  });
}

export async function ingestMailboxAuthoredMessage(
  prisma: PrismaClient,
  input: InboundEmailInput,
) {
  return prisma.$transaction(async (transaction) => {
    const existingMessage = await transaction.ticketMessage.findFirst({
      where: {
        gmailMessageId: input.gmailMessageId,
        ticket: { mailboxId: input.mailboxId },
      },
      include: { ticket: true },
    });
    if (existingMessage) {
      return {
        ticket: existingMessage.ticket,
        created: false as const,
        messageCreated: false as const,
        skipped: false as const,
      };
    }

    const existingTicket = await transaction.ticket.findUnique({
      where: {
        mailboxId_gmailThreadId: {
          mailboxId: input.mailboxId,
          gmailThreadId: input.gmailThreadId,
        },
      },
    });
    if (!existingTicket) {
      return {
        ticket: null,
        created: false as const,
        messageCreated: false as const,
        skipped: true as const,
      };
    }

    await transaction.ticketMessage.create({
      data: {
        ticketId: existingTicket.id,
        gmailMessageId: input.gmailMessageId,
        direction: "OUTBOUND",
        fromAddress: input.fromAddress,
        toAddresses: input.toAddresses,
        subject: input.subject,
        textBody: input.textBody,
        htmlBody: input.htmlBody,
        inReplyTo: input.inReplyTo,
        referencesHeader: input.referencesHeader,
        sentAt: input.sentAt,
      },
    });

    return {
      ticket: existingTicket,
      created: false as const,
      messageCreated: true as const,
      skipped: false as const,
    };
  });
}

export async function takeTicket(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor },
) {
  if (input.actor.role !== "CS_EXECUTIVE") {
    throw new Error("Only a CS Executive can take a ticket");
  }

  return prisma.$transaction((transaction) =>
    createTicketAssignment(transaction, {
      ticketId: input.ticketId,
      assigneeId: input.actor.id,
      actorId: input.actor.id,
      source: "SELF",
    }),
  );
}

export async function assignTicket(
  prisma: PrismaClient,
  input: { ticketId: string; assigneeId: string; actor: TicketActor },
) {
  return assignTicketToExecutive(prisma, input);
}

export async function changeTicketStatus(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    toStatus: TicketStatus;
    actor: TicketActor;
    reason: string;
  },
) {
  return prisma.$transaction(async (transaction) => {
    await assertTicketAccess(transaction, input.ticketId, input.actor);
    return transitionTicket(transaction, {
      ticketId: input.ticketId,
      actorId: input.actor.id,
      toStatus: input.toStatus,
      reason: input.reason,
    });
  });
}

export async function recordAgentReply(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    gmailMessageId: string;
    fromAddress: string;
    toAddresses: string[];
    subject: string;
    textBody: string;
    htmlBody?: string;
    inReplyTo?: string;
    referencesHeader?: string;
    sentAt: Date;
  },
) {
  return prisma.$transaction(async (transaction) => {
    const ticket = await assertTicketAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    await transaction.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        gmailMessageId: input.gmailMessageId,
        direction: "OUTBOUND",
        fromAddress: input.fromAddress,
        toAddresses: input.toAddresses,
        subject: input.subject,
        textBody: input.textBody,
        htmlBody: input.htmlBody,
        inReplyTo: input.inReplyTo,
        referencesHeader: input.referencesHeader,
        sentAt: input.sentAt,
        createdById: input.actor.id,
      },
    });

    const now = input.sentAt;
    const clock = recordFirstResponse(
      {
        firstResponseDueAt: ticket.firstResponseDueAt,
        resolutionDueAt: ticket.resolutionDueAt,
        firstRespondedAt: ticket.firstRespondedAt,
        resolvedAt: ticket.resolvedAt,
        pausedAt: ticket.slaPausedAt,
        pausedMs: ticket.slaPausedMs,
      },
      now,
    );
    await transaction.ticket.update({
      where: { id: ticket.id },
      data: { firstRespondedAt: clock.firstRespondedAt },
    });
    if (ticket.status === "NEW" || ticket.status === "OPEN") {
      return transitionTicket(transaction, {
        ticketId: ticket.id,
        actorId: input.actor.id,
        toStatus: "IN_PROGRESS",
        reason: "Agent replied to the customer",
      });
    }
    return transaction.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
  });
}

export async function addInternalNote(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor; body: string },
) {
  const textBody = input.body.trim();
  if (!textBody) {
    throw new Error("Note cannot be empty");
  }

  return prisma.$transaction(async (transaction) => {
    const ticket = await assertTicketAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    await transaction.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        gmailMessageId: `internal:${randomUUID()}`,
        direction: "INTERNAL",
        fromAddress: "internal",
        toAddresses: [],
        subject: ticket.subject,
        textBody,
        sentAt: new Date(),
        createdById: input.actor.id,
      },
    });
    return transaction.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
  });
}

export async function updateTicketTriage(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    category?: TicketCategory;
    intakeChannel?: IntakeChannel;
    projectReference?: string | null;
    clientDueAt?: Date | null;
    clientDueLabel?: string | null;
    actionable?: boolean;
  },
) {
  return prisma.$transaction(async (transaction) => {
    await assertTicketAccess(transaction, input.ticketId, input.actor);
    const ticket = await transaction.ticket.update({
      where: { id: input.ticketId },
      data: {
        category: input.category,
        intakeChannel: input.intakeChannel,
        projectReference: input.projectReference,
        clientDueAt: input.clientDueAt,
        clientDueLabel: input.clientDueLabel,
        actionable: input.actionable,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "TICKET_TRIAGE_UPDATED",
        details: { ticketId: ticket.id, ticketNumber: ticket.number },
      },
    });
    return ticket;
  });
}

export async function listRelatedTickets(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor },
) {
  return prisma.$transaction(async (transaction) => {
    const ticket = await assertTicketAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    if (!ticket.projectReference) {
      return [];
    }

    const related = await transaction.ticket.findMany({
      where: {
        projectReference: ticket.projectReference,
        id: { not: ticket.id },
        ...(input.actor.role === "CS_EXECUTIVE"
          ? { assignment: { assigneeId: input.actor.id } }
          : {}),
      },
      select: { id: true, number: true, subject: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return related;
  });
}

const ticketListInclude = {
  assignment: { include: { assignee: true } },
  mailbox: true,
  _count: { select: { messages: true } },
  aiInsights: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { summary: true },
  },
  messages: {
    where: { direction: "INBOUND" as const },
    orderBy: { sentAt: "desc" as const },
    take: 1,
    select: { sentAt: true },
  },
} satisfies Prisma.TicketInclude;

export function buildTicketListWhere(
  actor: TicketActor,
  filter: TicketListFilter,
  cursorTicket?: { id: string; createdAt: Date } | null,
): Prisma.TicketWhereInput {
  const actionable = filter.actionable ?? true;
  const view =
    actor.role === "CS_EXECUTIVE"
      ? filter.view === "unassigned"
        ? "unassigned"
        : "mine"
      : (filter.view ?? "all");
  const assignmentFilter =
    view === "mine"
      ? { assignment: { assigneeId: actor.id } }
      : view === "unassigned"
        ? { assignment: null }
        : {};

  const extraFilters: Prisma.TicketWhereInput[] = [];
  if (filter.search) {
    extraFilters.push({
      OR: [
        { number: { contains: filter.search, mode: "insensitive" } },
        { subject: { contains: filter.search, mode: "insensitive" } },
        {
          customerEmail: {
            contains: filter.search,
            mode: "insensitive",
          },
        },
      ],
    });
  }
  if (cursorTicket) {
    extraFilters.push({
      OR: [
        { createdAt: { lt: cursorTicket.createdAt } },
        {
          AND: [
            { createdAt: cursorTicket.createdAt },
            { id: { lt: cursorTicket.id } },
          ],
        },
      ],
    });
  }

  return {
    status: filter.status,
    mailboxId: filter.mailboxId,
    actionable,
    category: filter.category,
    ...assignmentFilter,
    AND: extraFilters.length > 0 ? extraFilters : undefined,
  };
}

export async function listTicketsForUser(
  prisma: PrismaClient,
  actor: TicketActor,
  filter: TicketListFilter = {},
) {
  const take = Math.min(Math.max(filter.take ?? 50, 1), 50);
  const cursorTicket = filter.cursor
    ? await prisma.ticket.findUnique({
        where: { id: filter.cursor },
        select: { id: true, createdAt: true },
      })
    : null;

  const rows = await prisma.ticket.findMany({
    where: buildTicketListWhere(actor, filter, cursorTicket),
    include: ticketListInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    rows: page,
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}

const ticketDetailInclude = {
  assignment: true,
  mailbox: true,
  messages: { orderBy: { sentAt: "asc" as const } },
  statusEvents: { orderBy: { createdAt: "asc" as const } },
  attachments: true,
  aiInsights: { orderBy: { createdAt: "desc" as const } },
  fileLinks: { orderBy: { createdAt: "asc" as const } },
  client: { select: { id: true, internalName: true } },
} satisfies Prisma.TicketInclude;

export async function getTicketForUser(
  prisma: PrismaClient,
  ticketId: string,
  actor: TicketActor,
) {
  return prisma.$transaction(async (transaction) => {
    await assertTicketAccess(transaction, ticketId, actor);
    return transaction.ticket.findUniqueOrThrow({
      where: { id: ticketId },
      include: ticketDetailInclude,
    });
  });
}

export { markTicketRead, listReadCursorsForTickets } from "./read-cursor";

async function assertTicketAccess(
  transaction: Prisma.TransactionClient,
  ticketId: string,
  actor: TicketActor,
  include?: Prisma.TicketInclude,
) {
  const ticket = await transaction.ticket.findUnique({
    where: { id: ticketId },
    include: include ?? { assignment: true },
  });
  if (!ticket) {
    throw new Error("Ticket not found");
  }
  if (actor.role === "CS_EXECUTIVE") {
    const assignment = "assignment" in ticket ? ticket.assignment : null;
    const assigneeId =
      assignment && typeof assignment === "object" && "assigneeId" in assignment
        ? assignment.assigneeId
        : (
            await transaction.ticketAssignment.findUnique({
              where: { ticketId },
            })
          )?.assigneeId;
    if (assigneeId !== actor.id) {
      throw new Error("Ticket is not assigned to this CS Executive");
    }
  }
  return ticket;
}

async function transitionTicket(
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

export async function updateTicketPriority(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    priority: TicketPriority;
    reason: string;
  },
) {
  return prisma.$transaction(async (transaction) => {
    const ticket = await assertTicketAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    if (ticket.priority === input.priority) {
      return ticket;
    }
    await ensureSlaPolicies(transaction);
    const policy = await transaction.slaPolicy.findUniqueOrThrow({
      where: { priority: input.priority },
    });
    const clock = createSlaClock(input.priority, ticket.createdAt, {
      ...DEFAULT_SLA_POLICIES,
      [input.priority]: {
        firstResponseMinutes: policy.firstResponseMinutes,
        resolutionMinutes: policy.resolutionMinutes,
      },
    });
    const pausedClock = applySlaStatusChange(
      {
        ...clock,
        firstRespondedAt: ticket.firstRespondedAt,
        resolvedAt: ticket.resolvedAt,
        pausedAt: ticket.slaPausedAt,
        pausedMs: ticket.slaPausedMs,
      },
      ticket.status,
      ticket.status,
      ticket.createdAt,
    );
    const updated = await transaction.ticket.update({
      where: { id: ticket.id },
      data: {
        priority: input.priority,
        slaPolicyId: policy.id,
        firstResponseDueAt: pausedClock.firstResponseDueAt,
        resolutionDueAt: pausedClock.resolutionDueAt,
        slaPausedAt: pausedClock.pausedAt,
        slaPausedMs: pausedClock.pausedMs,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "TICKET_PRIORITY_UPDATED",
        details: {
          ticketId: ticket.id,
          ticketNumber: ticket.number,
          fromPriority: ticket.priority,
          toPriority: input.priority,
          reason: input.reason,
        },
      },
    });
    return updated;
  });
}

export async function applyAiTriage(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    insightId: string;
  },
) {
  return prisma.$transaction(async (transaction) => {
    await assertTicketAccess(transaction, input.ticketId, input.actor);
    const insight = await transaction.aiInsight.findFirst({
      where: {
        id: input.insightId,
        ticketId: input.ticketId,
        status: "READY",
      },
    });
    if (!insight) {
      throw new Error("AI triage is not ready to apply.");
    }

    const ticket = await transaction.ticket.findUniqueOrThrow({
      where: { id: input.ticketId },
    });
    const mappedCategory = insight.category
      ? mapAiCategoryToTicketCategory(insight.category)
      : null;

    if (mappedCategory && mappedCategory !== ticket.category) {
      await transaction.ticket.update({
        where: { id: ticket.id },
        data: { category: mappedCategory },
      });
    }

    if (insight.priority && insight.priority !== ticket.priority) {
      await ensureSlaPolicies(transaction);
      const policy = await transaction.slaPolicy.findUniqueOrThrow({
        where: { priority: insight.priority },
      });
      const clock = createSlaClock(insight.priority, ticket.createdAt, {
        ...DEFAULT_SLA_POLICIES,
        [insight.priority]: {
          firstResponseMinutes: policy.firstResponseMinutes,
          resolutionMinutes: policy.resolutionMinutes,
        },
      });
      const pausedClock = applySlaStatusChange(
        {
          ...clock,
          firstRespondedAt: ticket.firstRespondedAt,
          resolvedAt: ticket.resolvedAt,
          pausedAt: ticket.slaPausedAt,
          pausedMs: ticket.slaPausedMs,
        },
        ticket.status,
        ticket.status,
        ticket.createdAt,
      );
      await transaction.ticket.update({
        where: { id: ticket.id },
        data: {
          priority: insight.priority,
          slaPolicyId: policy.id,
          firstResponseDueAt: pausedClock.firstResponseDueAt,
          resolutionDueAt: pausedClock.resolutionDueAt,
          slaPausedAt: pausedClock.pausedAt,
          slaPausedMs: pausedClock.pausedMs,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: input.actor.id,
          targetId: input.actor.id,
          action: "TICKET_PRIORITY_UPDATED",
          details: {
            ticketId: ticket.id,
            ticketNumber: ticket.number,
            fromPriority: ticket.priority,
            toPriority: insight.priority,
            reason: "Applied from AI triage",
          },
        },
      });
    }

    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        action: "AI_TRIAGE_APPLIED",
        details: {
          ticketId: ticket.id,
          ticketNumber: ticket.number,
          insightId: insight.id,
          category: mappedCategory,
          priority: insight.priority,
        },
      },
    });

    return transaction.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      include: ticketDetailInclude,
    });
  });
}

async function nextTicketSequence(transaction: Prisma.TransactionClient) {
  await transaction.$executeRawUnsafe(
    "CREATE SEQUENCE IF NOT EXISTS ticket_number_seq START WITH 1",
  );
  const rows = await transaction.$queryRaw<Array<{ next: bigint | number }>>`
    SELECT nextval('ticket_number_seq') AS next
  `;
  return Number(rows[0]?.next ?? 0);
}

function inboundMessageUnchecked(
  ticketId: string,
  input: InboundEmailInput,
): Prisma.TicketMessageUncheckedCreateInput {
  return {
    ticketId,
    gmailMessageId: input.gmailMessageId,
    direction: "INBOUND",
    fromAddress: input.fromAddress,
    toAddresses: input.toAddresses,
    subject: input.subject,
    textBody: input.textBody,
    htmlBody: input.htmlBody,
    inReplyTo: input.inReplyTo,
    referencesHeader: input.referencesHeader,
    sentAt: input.sentAt,
  };
}

function triageInbound(
  mailboxAddress: string,
  input: InboundEmailInput,
  excludedSenders: readonly string[],
) {
  return {
    classified: classifyInboundEmail({
      mailboxAddress,
      fromAddress: input.fromAddress,
      subject: input.subject,
      textBody: input.textBody,
      htmlBody: input.htmlBody,
      autoSubmitted: input.autoSubmitted,
      excludedSenders,
    }),
    fileLinks: extractFileLinks(input.textBody, input.htmlBody),
    projectReference: extractProjectReference(input.subject, input.textBody),
    due: extractClientDue(`${input.subject}\n${input.textBody}`, input.sentAt),
  };
}

type InboundTriage = ReturnType<typeof triageInbound>;

async function appendInboundToExistingTicket(
  transaction: Prisma.TransactionClient,
  input: {
    existingTicket: Ticket;
    input: InboundEmailInput;
    triage: InboundTriage;
  },
) {
  const previousStatus = input.existingTicket.status;
  let reopened = false;
  if (input.triage.classified.actionable) {
    const nextStatus = statusAfterCustomerReply(input.existingTicket.status);
    if (nextStatus !== input.existingTicket.status) {
      reopened = true;
      await transitionTicket(transaction, {
        ticketId: input.existingTicket.id,
        toStatus: nextStatus,
        reason: "Customer reply reopened the ticket",
      });
    }
  }
  await transaction.ticketMessage.create({
    data: inboundMessageUnchecked(input.existingTicket.id, input.input),
  });
  if (input.triage.fileLinks.length > 0) {
    await transaction.ticketFileLink.createMany({
      data: input.triage.fileLinks.map((link) => ({
        ticketId: input.existingTicket.id,
        ...link,
      })),
    });
  }
  const ticket = await transaction.ticket.findUniqueOrThrow({
    where: { id: input.existingTicket.id },
    include: { assignment: true },
  });
  if (ticket.assignment && input.triage.classified.actionable) {
    const assigneeId = ticket.assignment.assigneeId;
    await notifyUser(transaction, {
      userId: assigneeId,
      ticketId: ticket.id,
      title: "Customer replied",
      body: `${ticket.number}: ${ticket.subject}`,
      dedupeKey: inboundDedupeKey(
        ticket.id,
        assigneeId,
        input.input.gmailMessageId,
      ),
    });
    if (reopened) {
      await notifyUser(transaction, {
        userId: assigneeId,
        ticketId: ticket.id,
        title: "Ticket reopened",
        body: `${ticket.number} reopened from ${previousStatus}`,
        dedupeKey: reopenDedupeKey(ticket.id, assigneeId, previousStatus),
      });
    }
  }
  return { ticket, created: false as const, messageCreated: true as const };
}

async function logThreadIdMismatchAudit(
  transaction: Prisma.TransactionClient,
  input: {
    ticketId: string;
    input: InboundEmailInput;
    matchedTicketNumber: string;
  },
) {
  const ticket = await transaction.ticket.findUnique({
    where: { id: input.ticketId },
    include: { assignment: true },
  });
  const actorId =
    ticket?.assignment?.assigneeId ??
    (
      await transaction.user.findFirst({
        where: { role: "ADMIN", accountStatus: "ACTIVE" },
        select: { id: true },
      })
    )?.id;
  if (!actorId) {
    return;
  }
  await transaction.auditLog.create({
    data: {
      actorId,
      targetId: actorId,
      action: "THREAD_ID_MISMATCH",
      details: {
        ticketId: input.ticketId,
        matchedTicketNumber: input.matchedTicketNumber,
        gmailThreadId: input.input.gmailThreadId,
        gmailMessageId: input.input.gmailMessageId,
      },
    },
  });
}
