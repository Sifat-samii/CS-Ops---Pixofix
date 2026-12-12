import type { Prisma, PrismaClient, Ticket } from "../../../generated/prisma/client";
import { randomUUID } from "node:crypto";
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
import { FOLLOWER_ERRORS } from "../domain/followers";
import { ASSIGNMENT_ERRORS, type TicketActor } from "../domain/assignment";
import { hasUnreadInbound } from "../domain/read-cursor";
import { listReadCursorsForTickets } from "./read-cursor";
import { parseTicketTags } from "../domain/tags";
import {
  FOLLOW_UP_CREATED_REASON,
  followUpTicketData,
  shouldCreateFollowUp,
} from "../domain/follow-up";
import {
  statusAfterAgentReply,
  statusAfterCustomerReply,
  type TicketStatus,
} from "../domain/status";
import { mailboxPurpose, type MailboxPurpose } from "../domain/mailbox-purpose";
import { formatTicketNumber } from "../domain/ticket-number";
import {
  CLIENT_SUPPORT_WORKSTREAM,
  workstreamForMailbox,
  type TicketWorkstream,
} from "../domain/workstream";
import { ensureSlaPolicies } from "./sla-policies";
import {
  assignTicket as assignTicketToExecutive,
  createTicketAssignment,
  reassignTicket,
  releaseTicket as releaseTicketToQueue,
} from "./assignment-service";
import { transitionTicket } from "./transition";

export type { TicketActor };

export type InboundEmailInput = {
  mailboxId: string;
  gmailThreadId: string;
  gmailMessageId: string;
  subject: string;
  customerEmail: string;
  customerName?: string;
  fromAddress: string;
  toAddresses: string[];
  ccAddresses?: string[];
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  referencesHeader?: string;
  sentAt: Date;
  priority?: TicketPriority;
  autoSubmitted?: string;
};

export type TicketListView = "all" | "unassigned" | "mine" | "following";

export type TicketListFilter = {
  status?: TicketStatus;
  statuses?: TicketStatus[];
  priority?: TicketPriority;
  priorities?: TicketPriority[];
  search?: string;
  mailboxId?: string;
  mailboxIds?: string[];
  actionable?: boolean;
  includeNoise?: boolean;
  view?: TicketListView;
  category?: TicketCategory;
  categories?: TicketCategory[];
  assigneeId?: string;
  clientIds?: string[];
  tagsAny?: string[];
  tagsAll?: string[];
  needsFirstResponse?: boolean;
  dueBefore?: Date;
  createdAtGte?: Date;
  firstTicketClientSince?: Date;
  releasedUnassigned?: boolean;
  ticketIds?: string[];
  workstream?: TicketWorkstream;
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
    const matchedContact = await transaction.clientContact.findFirst({
      where: {
        email: { equals: input.customerEmail, mode: "insensitive" },
        kind: { in: ["POC", "CC"] },
      },
      select: { clientId: true },
    });
    const triage = triageInbound(
      mailbox.address,
      input,
      excludedSenders,
      Boolean(matchedContact),
    );

    const existingTicket = await findCurrentTicketForThread(transaction, {
      mailboxId: input.mailboxId,
      gmailThreadId: input.gmailThreadId,
    });

    if (existingTicket) {
      if (
        shouldCreateFollowUp(
          existingTicket.status,
          triage.classified.actionable,
        )
      ) {
        return createFollowUpFromClosed(transaction, {
          parent: existingTicket,
          inbound: { input, triage },
        });
      }
      return appendInboundToExistingTicket(transaction, {
        existingTicket,
        input,
        triage,
      });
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
    const number = await allocateTicketNumber(transaction, mailbox.address);
    const workstream = workstreamForMailbox(mailbox.address);
    const ticket = await transaction.ticket.create({
      data: {
        number,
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
        workstream,
        messages: {
          create: {
            gmailMessageId: input.gmailMessageId,
            direction: "INBOUND",
            fromAddress: input.fromAddress,
            toAddresses: input.toAddresses,
            ccAddresses: input.ccAddresses ?? [],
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

    const existingTicket = await findCurrentTicketForThread(transaction, {
      mailboxId: input.mailboxId,
      gmailThreadId: input.gmailThreadId,
    });
    if (!existingTicket || existingTicket.status === "CLOSED") {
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
        ccAddresses: input.ccAddresses ?? [],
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

/**
 * Both roles may hold work. Admins take tickets themselves without a presence
 * gate; round-robin and Admin-directed routing stay executive-only.
 */
export async function takeTicket(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor },
) {
  return prisma.$transaction(async (transaction) => {
    if (input.actor.role === "CS_EXECUTIVE") {
      const following = await transaction.ticketFollower.findUnique({
        where: {
          ticketId_userId: {
            ticketId: input.ticketId,
            userId: input.actor.id,
          },
        },
        select: { id: true },
      });
      if (following) {
        throw new Error(FOLLOWER_ERRORS.CANNOT_TAKE);
      }
    }
    return createTicketAssignment(transaction, {
      ticketId: input.ticketId,
      assigneeId: input.actor.id,
      actorId: input.actor.id,
      source: "SELF",
    });
  });
}

export async function releaseTicket(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor; reason?: string },
) {
  return releaseTicketToQueue(prisma, input);
}

export async function assignTicket(
  prisma: PrismaClient,
  input: { ticketId: string; assigneeId: string; actor: TicketActor },
) {
  return assignTicketToExecutive(prisma, input);
}

/**
 * Admin properties dropdown: pick a person (including self) or clear to
 * unassigned. Executives still Take from the desk; this path is Admin-only.
 */
export async function setTicketAssignee(
  prisma: PrismaClient,
  input: { ticketId: string; assigneeId: string | null; actor: TicketActor },
) {
  if (input.actor.role !== "ADMIN") {
    throw new Error(ASSIGNMENT_ERRORS.NOT_ADMIN);
  }
  const current = await prisma.ticketAssignment.findUnique({
    where: { ticketId: input.ticketId },
    select: { assigneeId: true },
  });
  const nextId = input.assigneeId?.trim() ? input.assigneeId.trim() : null;
  if ((current?.assigneeId ?? null) === nextId) {
    return;
  }
  if (nextId === null) {
    await releaseTicket(prisma, { ticketId: input.ticketId, actor: input.actor });
    return;
  }
  if (nextId === input.actor.id) {
    if (current) {
      await releaseTicket(prisma, { ticketId: input.ticketId, actor: input.actor });
    }
    await takeTicket(prisma, { ticketId: input.ticketId, actor: input.actor });
    return;
  }
  if (current) {
    await reassignTicket(prisma, {
      ticketId: input.ticketId,
      assigneeId: nextId,
      actor: input.actor,
    });
    return;
  }
  await assignTicket(prisma, {
    ticketId: input.ticketId,
    assigneeId: nextId,
    actor: input.actor,
  });
}

export async function createFollowUpTicket(
  prisma: PrismaClient,
  input: { ticketId: string; actor: TicketActor },
) {
  return prisma.$transaction(async (transaction) => {
    const parent = await assertTicketWorkAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    if (parent.status !== "CLOSED") {
      throw new Error("Only a closed ticket can create a follow-up");
    }
    const result = await createFollowUpFromClosed(transaction, {
      parent,
      actorId: input.actor.id,
    });
    return transaction.ticket.findUniqueOrThrow({
      where: { id: result.ticket.id },
      include: { assignment: true },
    });
  });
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
    await assertTicketWorkAccess(transaction, input.ticketId, input.actor);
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
    ccAddresses?: string[];
    subject: string;
    textBody: string;
    htmlBody?: string;
    inReplyTo?: string;
    referencesHeader?: string;
    sentAt: Date;
    delivery?: "SENT" | "HELD";
    afterStatus?: TicketStatus;
  },
) {
  return prisma.$transaction(async (transaction) => {
    const ticket = await assertTicketWorkAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    await transaction.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        gmailMessageId: input.gmailMessageId,
        direction: "OUTBOUND",
        delivery: input.delivery ?? "SENT",
        fromAddress: input.fromAddress,
        toAddresses: input.toAddresses,
        ccAddresses: input.ccAddresses ?? [],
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
    if (input.afterStatus) {
      if (input.afterStatus === ticket.status) {
        return transaction.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
      }
      return transitionTicket(transaction, {
        ticketId: ticket.id,
        actorId: input.actor.id,
        toStatus: input.afterStatus,
        reason: "Submitted with reply",
      });
    }
    const nextStatus = statusAfterAgentReply(ticket.status);
    if (nextStatus !== ticket.status) {
      return transitionTicket(transaction, {
        ticketId: ticket.id,
        actorId: input.actor.id,
        toStatus: nextStatus,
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
    const note = await transaction.ticketMessage.create({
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
    return {
      ticket: await transaction.ticket.findUniqueOrThrow({
        where: { id: ticket.id },
      }),
      messageId: note.id,
    };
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
    await assertTicketWorkAccess(transaction, input.ticketId, input.actor);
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
        ticketId: ticket.id,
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
          ? executiveTicketVisibilityWhere(input.actor.id)
          : {}),
      },
      select: { id: true, number: true, subject: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return related;
  });
}

export async function listCustomerTicketHistory(
  prisma: PrismaClient,
  input: {
    actor: TicketActor;
    clientId?: string | null;
    customerEmail: string;
    excludeTicketId?: string;
    take?: number;
  },
) {
  const take = input.take ?? 50;
  const identity: Prisma.TicketWhereInput[] = [
    {
      customerEmail: {
        equals: input.customerEmail,
        mode: "insensitive",
      },
    },
  ];
  if (input.clientId) {
    identity.push({ clientId: input.clientId });
  }
  return prisma.ticket.findMany({
    where: {
      ...(input.excludeTicketId
        ? { id: { not: input.excludeTicketId } }
        : {}),
      AND: [
        { OR: identity },
        ...(input.actor.role === "CS_EXECUTIVE"
          ? [executiveTicketVisibilityWhere(input.actor.id)]
          : []),
      ],
    },
    select: {
      id: true,
      number: true,
      subject: true,
      status: true,
      createdAt: true,
      messages: {
        where: { direction: "INBOUND" },
        orderBy: { sentAt: "asc" },
        take: 1,
        select: { textBody: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export const ticketListInclude = {
  assignment: { include: { assignee: true } },
  mailbox: true,
  client: { select: { id: true, internalName: true } },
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
  followers: {
    include: {
      user: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.TicketInclude;

export function buildTicketListWhere(
  actor: TicketActor,
  filter: TicketListFilter,
  cursorTicket?: { id: string; createdAt: Date } | null,
): Prisma.TicketWhereInput {
  const liveStatuses: readonly TicketStatus[] = [
    "NEW",
    "OPEN",
    "PENDING_CUSTOMER",
    "ON_HOLD",
  ];
  let actionable =
    filter.includeNoise === true
      ? undefined
      : typeof filter.actionable === "boolean"
        ? filter.actionable
        : true;
  const view =
    filter.view === "following"
      ? "following"
      : actor.role === "CS_EXECUTIVE"
        ? filter.view === "unassigned"
          ? "unassigned"
          : "mine"
        : (filter.view ?? "all");
  const assignmentFilter =
    view === "mine"
      ? { assignment: { assigneeId: actor.id } }
      : view === "unassigned"
        ? { assignment: null }
        : view === "following"
          ? { followers: { some: { userId: actor.id } } }
          : {};

  const extraFilters: Prisma.TicketWhereInput[] = [];
  const statusIn = mergeDimension(filter.status, filter.statuses);
  const priorityIn = mergeDimension(filter.priority, filter.priorities);
  const categoryIn = mergeDimension(filter.category, filter.categories);
  const mailboxIdIn = mergeDimension(filter.mailboxId, filter.mailboxIds);
  const clientIds = dedupe(filter.clientIds);
  const tagsAny = dedupe(filter.tagsAny);
  const tagsAll = dedupe(filter.tagsAll);

  if (statusIn && statusIn.length === 0) {
    extraFilters.push({ id: { in: [] } });
  } else if (statusIn && statusIn.length === 1) {
    extraFilters.push({ status: statusIn[0] });
  } else if (statusIn && statusIn.length > 1) {
    extraFilters.push({ status: { in: statusIn } });
  }
  if (priorityIn && priorityIn.length === 0) {
    extraFilters.push({ id: { in: [] } });
  } else if (priorityIn && priorityIn.length === 1) {
    extraFilters.push({ priority: priorityIn[0] });
  } else if (priorityIn && priorityIn.length > 1) {
    extraFilters.push({ priority: { in: priorityIn } });
  }
  if (categoryIn && categoryIn.length === 0) {
    extraFilters.push({ id: { in: [] } });
  } else if (categoryIn && categoryIn.length === 1) {
    extraFilters.push({ category: categoryIn[0] });
  } else if (categoryIn && categoryIn.length > 1) {
    extraFilters.push({ category: { in: categoryIn } });
  }
  if (mailboxIdIn && mailboxIdIn.length === 0) {
    extraFilters.push({ id: { in: [] } });
  } else if (mailboxIdIn && mailboxIdIn.length === 1) {
    extraFilters.push({ mailboxId: mailboxIdIn[0] });
  } else if (mailboxIdIn && mailboxIdIn.length > 1) {
    extraFilters.push({ mailboxId: { in: mailboxIdIn } });
  }
  if (clientIds && clientIds.length === 0) {
    extraFilters.push({ id: { in: [] } });
  } else if (clientIds && clientIds.length > 0) {
    extraFilters.push({ clientId: { in: clientIds } });
  }
  if (tagsAny && tagsAny.length > 0) {
    extraFilters.push({ tags: { hasSome: tagsAny } });
  }
  if (tagsAll && tagsAll.length > 0) {
    extraFilters.push({ tags: { hasEvery: tagsAll } });
  }
  if (filter.assigneeId) {
    extraFilters.push({ assignment: { assigneeId: filter.assigneeId } });
  }
  if (filter.dueBefore) {
    extraFilters.push({ clientDueAt: { lte: filter.dueBefore } });
  }
  if (filter.createdAtGte) {
    extraFilters.push({ createdAt: { gte: filter.createdAtGte } });
  }
  if (filter.releasedUnassigned) {
    extraFilters.push({ releases: { some: {} } });
  }
  if (filter.ticketIds) {
    extraFilters.push({ id: { in: filter.ticketIds } });
  }
  if (filter.firstTicketClientSince && !filter.ticketIds) {
    extraFilters.push({
      clientId: { not: null },
      client: { createdAt: { gte: filter.firstTicketClientSince } },
    });
  }
  if (filter.needsFirstResponse) {
    actionable = true;
    extraFilters.push({ firstRespondedAt: null });
    const narrowedStatuses = intersectIn(statusIn, liveStatuses);
    if (narrowedStatuses.length === 0) {
      extraFilters.push({ id: { in: [] } });
    } else if (narrowedStatuses.length === 1) {
      extraFilters.push({ status: narrowedStatuses[0] });
    } else {
      extraFilters.push({ status: { in: narrowedStatuses } });
    }
  }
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
    actionable,
    workstream: filter.workstream ?? CLIENT_SUPPORT_WORKSTREAM,
    ...assignmentFilter,
    AND: extraFilters.length > 0 ? extraFilters : undefined,
  };
}

export async function listFirstWorkTicketIdsSince(
  prisma: PrismaClient,
  since: Date,
): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT t.id
    FROM "Ticket" t
    INNER JOIN "Client" c ON c.id = t."clientId"
    WHERE c."createdAt" >= ${since}
      AND t."clientId" IS NOT NULL
      AND t.actionable = true
      AND NOT EXISTS (
        SELECT 1
        FROM "Ticket" older
        WHERE older."clientId" = t."clientId"
          AND older.actionable = true
          AND (
            older."createdAt" < t."createdAt"
            OR (older."createdAt" = t."createdAt" AND older.id < t.id)
          )
      )
  `;
  return rows.map((row) => row.id);
}

function dedupe<T>(value: readonly T[] | undefined): T[] | undefined {
  if (!value || value.length === 0) {
    return undefined;
  }
  return [...new Set(value)];
}

function mergeDimension<T extends string>(
  single: T | undefined,
  many: readonly T[] | undefined,
): T[] | undefined {
  const uniqueMany = dedupe(many);
  if (!single && !uniqueMany) {
    return undefined;
  }
  if (!single) {
    return uniqueMany;
  }
  if (!uniqueMany) {
    return [single];
  }
  return uniqueMany.filter((entry) => entry === single);
}

function intersectIn<T extends string>(
  source: readonly T[] | undefined,
  allowed: readonly T[],
): T[] {
  if (!source || source.length === 0) {
    return [...allowed];
  }
  const allowedSet = new Set(allowed);
  return source.filter((entry) => allowedSet.has(entry));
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
  assignment: {
    include: {
      assignee: { select: { id: true, name: true, employeeId: true } },
    },
  },
  mailbox: true,
  messages: {
    orderBy: { sentAt: "asc" as const },
    select: {
      id: true,
      ticketId: true,
      gmailMessageId: true,
      direction: true,
      delivery: true,
      fromAddress: true,
      toAddresses: true,
      ccAddresses: true,
      subject: true,
      textBody: true,
      htmlBody: true,
      inReplyTo: true,
      referencesHeader: true,
      sentAt: true,
      createdById: true,
      createdAt: true,
      createdBy: { select: { name: true, designation: true } },
      attachments: {
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          scanStatus: true,
          gmailPartId: true,
          contentId: true,
          contentDisposition: true,
          emailResourceKind: true,
        },
        orderBy: { createdAt: "asc" as const },
      },
    },
  },
  statusEvents: { orderBy: { createdAt: "asc" as const } },
  attachments: true,
  aiInsights: { orderBy: { createdAt: "desc" as const } },
  fileLinks: { orderBy: { createdAt: "asc" as const } },
  client: { select: { id: true, internalName: true } },
  followUpOf: { select: { id: true, number: true } },
  followUps: {
    select: { id: true, number: true, status: true },
    orderBy: { createdAt: "desc" as const },
    take: 5,
  },
  followers: {
    include: {
      user: { select: { id: true, name: true, employeeId: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.TicketInclude;

export function isUnavailableTicketError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.message === "Ticket not found" ||
    error.message === "Ticket is not assigned to this CS Executive"
  );
}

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

/** Same view rules as getTicketForUser without loading the thread. */
export async function assertTicketViewAccess(
  prisma: PrismaClient,
  ticketId: string,
  actor: TicketActor,
): Promise<void> {
  await prisma.$transaction((transaction) =>
    assertTicketAccess(transaction, ticketId, actor),
  );
}

export { markTicketRead, listReadCursorsForTickets } from "./read-cursor";

const MAX_SESSION_UNREAD_IDS = 24;

export async function listUnreadInboundByTicketIds(
  prisma: PrismaClient,
  input: { actor: TicketActor; ticketIds: readonly string[] },
): Promise<Record<string, boolean>> {
  const ids = [
    ...new Set(input.ticketIds.filter((id) => id.length > 0)),
  ].slice(0, MAX_SESSION_UNREAD_IDS);
  if (ids.length === 0) {
    return {};
  }
  const tickets = await prisma.ticket.findMany({
    where: {
      id: { in: ids },
      ...(input.actor.role === "CS_EXECUTIVE"
        ? executiveTicketVisibilityWhere(input.actor.id)
        : {}),
    },
    select: {
      id: true,
      messages: {
        where: { direction: "INBOUND" },
        orderBy: { sentAt: "desc" },
        take: 1,
        select: { sentAt: true },
      },
    },
  });
  const cursors = await listReadCursorsForTickets(prisma, {
    userId: input.actor.id,
    ticketIds: tickets.map((ticket) => ticket.id),
  });
  const unread: Record<string, boolean> = {};
  for (const ticket of tickets) {
    unread[ticket.id] = hasUnreadInbound({
      latestInboundAt: ticket.messages[0]?.sentAt ?? null,
      lastReadAt: cursors.get(ticket.id) ?? null,
    });
  }
  return unread;
}

export function actorMayWorkTicket(
  actor: TicketActor,
  ticket: { assignment?: { assigneeId: string } | null },
): boolean {
  if (actor.role === "ADMIN") {
    return true;
  }
  return ticket.assignment?.assigneeId === actor.id;
}

export async function addTicketFollower(
  prisma: PrismaClient,
  input: { ticketId: string; userId: string; actor: TicketActor },
) {
  if (input.actor.role !== "ADMIN") {
    throw new Error(FOLLOWER_ERRORS.ADMIN_ONLY);
  }
  return prisma.$transaction(async (transaction) => {
    await transaction.ticket.findUniqueOrThrow({ where: { id: input.ticketId } });
    const user = await transaction.user.findFirst({
      where: {
        id: input.userId,
        role: { in: ["ADMIN", "CS_EXECUTIVE"] },
        accountStatus: "ACTIVE",
      },
      select: { id: true },
    });
    if (!user) {
      throw new Error(FOLLOWER_ERRORS.MUST_BE_STAFF);
    }
    const existing = await transaction.ticketFollower.findUnique({
      where: {
        ticketId_userId: { ticketId: input.ticketId, userId: input.userId },
      },
      select: { id: true },
    });
    if (existing) {
      throw new Error(FOLLOWER_ERRORS.ALREADY_FOLLOWING);
    }
    return transaction.ticketFollower.create({
      data: {
        ticketId: input.ticketId,
        userId: input.userId,
        createdById: input.actor.id,
      },
    });
  });
}

export async function removeTicketFollower(
  prisma: PrismaClient,
  input: { ticketId: string; userId: string; actor: TicketActor },
) {
  if (input.actor.role !== "ADMIN") {
    throw new Error(FOLLOWER_ERRORS.ADMIN_ONLY);
  }
  const deleted = await prisma.ticketFollower.deleteMany({
    where: { ticketId: input.ticketId, userId: input.userId },
  });
  if (deleted.count === 0) {
    throw new Error(FOLLOWER_ERRORS.NOT_FOLLOWING);
  }
}

export async function listTicketFollowerState(
  prisma: PrismaClient,
  ticketId: string,
) {
  const [extras, candidates] = await Promise.all([
    prisma.ticketFollower.findMany({
      where: { ticketId },
      include: {
        user: { select: { id: true, name: true, employeeId: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      where: {
        role: { in: ["ADMIN", "CS_EXECUTIVE"] },
        accountStatus: "ACTIVE",
        followedTickets: { none: { ticketId } },
      },
      select: { id: true, name: true, employeeId: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { extras, candidates };
}

function executiveTicketVisibilityWhere(actorId: string): Prisma.TicketWhereInput {
  return {
    OR: [
      { assignment: { assigneeId: actorId } },
      { followers: { some: { userId: actorId } } },
    ],
  };
}

async function resolveAssigneeId(
  transaction: Prisma.TransactionClient,
  ticketId: string,
  ticket: { assignment?: unknown },
): Promise<string | undefined> {
  const assignment = "assignment" in ticket ? ticket.assignment : null;
  if (assignment && typeof assignment === "object" && "assigneeId" in assignment) {
    const assigneeId = assignment.assigneeId;
    return typeof assigneeId === "string" ? assigneeId : undefined;
  }
  return (
    await transaction.ticketAssignment.findUnique({
      where: { ticketId },
    })
  )?.assigneeId;
}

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
    const assigneeId = await resolveAssigneeId(transaction, ticketId, ticket);
    if (assigneeId === actor.id) {
      return ticket;
    }
    const following = await transaction.ticketFollower.findUnique({
      where: { ticketId_userId: { ticketId, userId: actor.id } },
      select: { id: true },
    });
    if (!following) {
      throw new Error("Ticket is not assigned to this CS Executive");
    }
  }
  return ticket;
}

async function assertTicketWorkAccess(
  transaction: Prisma.TransactionClient,
  ticketId: string,
  actor: TicketActor,
  include?: Prisma.TicketInclude,
) {
  const ticket = await assertTicketAccess(transaction, ticketId, actor, include);
  if (actor.role === "ADMIN") {
    return ticket;
  }
  const assigneeId = await resolveAssigneeId(transaction, ticketId, ticket);
  if (assigneeId !== actor.id) {
    throw new Error("Ticket is not assigned to this CS Executive");
  }
  return ticket;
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
    const ticket = await assertTicketWorkAccess(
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
        ticketId: ticket.id,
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

export async function mutateTicketTags(
  prisma: PrismaClient,
  input: {
    ticketId: string;
    actor: TicketActor;
    add?: readonly string[];
    remove?: readonly string[];
    reason: string;
  },
) {
  return prisma.$transaction(async (transaction) => {
    const ticket = await assertTicketWorkAccess(
      transaction,
      input.ticketId,
      input.actor,
    );
    const add = normalizeTagMutationInput(input.add);
    const remove = normalizeTagMutationInput(input.remove);
    if (add.length === 0 && remove.length === 0) {
      throw new Error("Choose at least one tag to update.");
    }

    const current = new Set(ticket.tags);
    const before = [...current];
    for (const tag of remove) {
      current.delete(tag);
    }
    for (const tag of add) {
      current.add(tag);
    }
    const next = [...current];
    parseTicketTags(next.join(","));

    const unchanged =
      before.length === next.length && before.every((tag) => current.has(tag));
    if (unchanged) {
      return ticket;
    }

    const updated = await transaction.ticket.update({
      where: { id: ticket.id },
      data: { tags: next },
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actor.id,
        targetId: input.actor.id,
        ticketId: ticket.id,
        action: "TICKET_TAGS_UPDATED",
        details: {
          ticketId: ticket.id,
          ticketNumber: ticket.number,
          add,
          remove,
          tags: next,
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
    await assertTicketWorkAccess(transaction, input.ticketId, input.actor);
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
          ticketId: ticket.id,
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
        ticketId: ticket.id,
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

async function allocateTicketNumber(
  transaction: Prisma.TransactionClient,
  mailboxAddress: string,
) {
  const purpose = mailboxPurpose(mailboxAddress);
  const sequence = await nextTicketSequence(transaction, purpose);
  return formatTicketNumber(sequence, purpose);
}

async function nextTicketSequence(
  transaction: Prisma.TransactionClient,
  purpose: MailboxPurpose,
) {
  const rows =
    purpose === "PORTAL"
      ? await transaction.$queryRaw<Array<{ next: bigint | number }>>`
          SELECT nextval('ticket_number_datadesh_seq') AS next
        `
      : await transaction.$queryRaw<Array<{ next: bigint | number }>>`
          SELECT nextval('ticket_number_support_seq') AS next
        `;
  return Number(rows[0]?.next ?? 0);
}

function normalizeTagMutationInput(input: readonly string[] | undefined): string[] {
  if (!input || input.length === 0) {
    return [];
  }
  return parseTicketTags(input.join(","));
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
    ccAddresses: input.ccAddresses ?? [],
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
  knownClient: boolean,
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
      knownClient,
    }),
    fileLinks: extractFileLinks(input.textBody, input.htmlBody),
    projectReference: extractProjectReference(input.subject, input.textBody),
    due: extractClientDue(`${input.subject}\n${input.textBody}`, input.sentAt),
  };
}

type InboundTriage = ReturnType<typeof triageInbound>;

async function findCurrentTicketForThread(
  transaction: Prisma.TransactionClient,
  input: { mailboxId: string; gmailThreadId: string },
) {
  const open = await transaction.ticket.findFirst({
    where: {
      mailboxId: input.mailboxId,
      gmailThreadId: input.gmailThreadId,
      status: { not: "CLOSED" },
    },
    orderBy: { createdAt: "desc" },
  });
  if (open) {
    return open;
  }
  return transaction.ticket.findFirst({
    where: {
      mailboxId: input.mailboxId,
      gmailThreadId: input.gmailThreadId,
      status: "CLOSED",
    },
    orderBy: { createdAt: "desc" },
  });
}

async function createFollowUpFromClosed(
  transaction: Prisma.TransactionClient,
  input: {
    parent: Ticket;
    inbound?: { input: InboundEmailInput; triage: InboundTriage };
    actorId?: string;
  },
) {
  await transaction.$queryRaw`
    SELECT "id" FROM "Ticket" WHERE "id" = ${input.parent.id} FOR UPDATE
  `;
  const openSibling = await transaction.ticket.findFirst({
    where: {
      mailboxId: input.parent.mailboxId,
      gmailThreadId: input.parent.gmailThreadId,
      status: { not: "CLOSED" },
    },
  });
  if (openSibling) {
    if (input.inbound) {
      return appendInboundToExistingTicket(transaction, {
        existingTicket: openSibling,
        input: input.inbound.input,
        triage: input.inbound.triage,
      });
    }
    return {
      ticket: openSibling,
      created: false as const,
      messageCreated: false as const,
    };
  }

  const inboundInput = input.inbound?.input;
  const triage = input.inbound?.triage;
  const copied = followUpTicketData(
    {
      id: input.parent.id,
      mailboxId: input.parent.mailboxId,
      gmailThreadId: input.parent.gmailThreadId,
      subject: input.parent.subject,
      customerEmail: input.parent.customerEmail,
      customerName: input.parent.customerName,
      clientId: input.parent.clientId,
      tags: input.parent.tags,
      category: input.parent.category,
      intakeChannel: input.parent.intakeChannel,
      projectReference: input.parent.projectReference,
      priority: input.parent.priority,
      workstream: input.parent.workstream,
      actionable: input.parent.actionable,
    },
    inboundInput && triage
      ? {
          subject: inboundInput.subject,
          customerEmail: inboundInput.customerEmail,
          customerName:
            inboundInput.customerName ?? input.parent.customerName,
          actionable: triage.classified.actionable,
          category: triage.classified.category,
          intakeChannel: triage.classified.intakeChannel,
          projectReference:
            triage.projectReference ?? input.parent.projectReference,
        }
      : {},
  );

  const priority = copied.priority;
  await ensureSlaPolicies(transaction);
  const policy = await transaction.slaPolicy.findUniqueOrThrow({
    where: { priority },
  });
  const startedAt = inboundInput?.sentAt ?? new Date();
  const clock = createSlaClock(priority, startedAt, {
    ...DEFAULT_SLA_POLICIES,
    [priority]: {
      firstResponseMinutes: policy.firstResponseMinutes,
      resolutionMinutes: policy.resolutionMinutes,
    },
  });
  const mailbox = await transaction.emailMailbox.findUniqueOrThrow({
    where: { id: copied.mailboxId },
    select: { address: true },
  });
  const number = await allocateTicketNumber(transaction, mailbox.address);
  const workstream = workstreamForMailbox(mailbox.address);
  const ticket = await transaction.ticket.create({
    data: {
      number,
      mailboxId: copied.mailboxId,
      gmailThreadId: copied.gmailThreadId,
      subject: copied.subject,
      customerEmail: copied.customerEmail,
      customerName: copied.customerName ?? undefined,
      clientId: copied.clientId,
      tags: copied.tags,
      category: copied.category,
      intakeChannel: copied.intakeChannel,
      projectReference: copied.projectReference,
      priority: copied.priority,
      workstream,
      actionable: copied.actionable,
      followUpOfId: copied.followUpOfId,
      status: "NEW",
      slaPolicyId: policy.id,
      firstResponseDueAt: clock.firstResponseDueAt,
      resolutionDueAt: clock.resolutionDueAt,
      statusEvents: {
        create: {
          toStatus: "NEW",
          reason: FOLLOW_UP_CREATED_REASON,
        },
      },
      ...(inboundInput
        ? {
            messages: {
              create: {
                gmailMessageId: inboundInput.gmailMessageId,
                direction: "INBOUND" as const,
                fromAddress: inboundInput.fromAddress,
                toAddresses: inboundInput.toAddresses,
                ccAddresses: inboundInput.ccAddresses ?? [],
                subject: inboundInput.subject,
                textBody: inboundInput.textBody,
                htmlBody: inboundInput.htmlBody,
                inReplyTo: inboundInput.inReplyTo,
                referencesHeader: inboundInput.referencesHeader,
                sentAt: inboundInput.sentAt,
              },
            },
          }
        : {}),
      ...(triage && triage.fileLinks.length > 0
        ? { fileLinks: { create: triage.fileLinks } }
        : {}),
    },
  });

  if (input.actorId) {
    await createTicketAssignment(transaction, {
      ticketId: ticket.id,
      assigneeId: input.actorId,
      actorId: input.actorId,
      source: "SELF",
    });
  }

  return {
    ticket: await transaction.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    }),
    created: true as const,
    messageCreated: Boolean(inboundInput),
  };
}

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
        type: "CUSTOMER_REPLY",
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
        type: "TICKET_UPDATE",
        body: `${ticket.number} reopened from ${previousStatus}`,
        dedupeKey: reopenDedupeKey(ticket.id, assigneeId, previousStatus),
      });
    }
  }
  return { ticket, created: false as const, messageCreated: true as const };
}
