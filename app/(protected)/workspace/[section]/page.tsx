import { redirect } from "next/navigation";

import { ComingLater } from "../../../components/coming-later";
import { FileManagerView } from "../../../components/file-manager";
import { MessagesWorkspace } from "../../../components/messages-workspace";
import { SupportDeskView, type DeskMailboxFacet } from "../../../components/support-desk";
import { requiredRolesForPath } from "../../../../lib/auth/authorization";
import { requireRole } from "../../../../lib/auth/guards";
import { listPeople, listRail } from "../../../../lib/messages/server/message-service";
import { getPrismaClient } from "../../../../lib/prisma";
import { mailboxPurpose } from "../../../../lib/tickets/domain/mailbox-purpose";
import { evaluateSla } from "../../../../lib/tickets/domain/sla";
import type { TicketStatus } from "../../../../lib/tickets/domain/status";
import { toTicketRow } from "../../../../lib/tickets/server/presenters";
import {
  buildTicketListWhere,
  listTicketsForUser,
  type TicketListView,
} from "../../../../lib/tickets/server/ticket-service";

const TITLES: Record<string, string> = {
  "support-desk": "Support Desk",
  files: "Upload / Download",
  messages: "Messages",
};

const STATUSES = new Set<TicketStatus>([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "PENDING_CUSTOMER",
  "RESOLVED",
  "CLOSED",
]);

const VIEWS = new Set<TicketListView>(["all", "unassigned", "mine"]);

export default async function WorkspaceSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{
    q?: string;
    status?: string;
    mailbox?: string;
    view?: string;
    work?: string;
    cursor?: string;
    c?: string;
    m?: string;
  }>;
}) {
  const { section } = await params;
  const query = await searchParams;
  const pathname = `/workspace/${section}`;
  const user = await requireRole(requiredRolesForPath(pathname));
  const prisma = getPrismaClient();

  if (section === "assignment") {
    redirect("/workspace/support-desk?view=unassigned");
  }
  if (section === "assigned-task") {
    redirect("/workspace/support-desk?view=mine");
  }
  if (section === "tickets") {
    redirect("/workspace/support-desk?view=all");
  }

  if (section === "files") {
    return <FileManagerView />;
  }

  if (section === "messages") {
    const rail = await listRail(prisma, { actor: user });
    const people = await listPeople(prisma, { actor: user });
    return (
      <MessagesWorkspace
        canManageChannels={user.role === "ADMIN"}
        initialConversationId={query.c}
        initialMessageId={query.m}
        people={people}
        rail={rail}
        viewer={{ id: user.id, name: user.name, employeeId: user.employeeId, role: user.role }}
      />
    );
  }

  if (section !== "support-desk") {
    return <ComingLater title={TITLES[section] ?? "Protected workspace"} />;
  }

  const mailboxFacet: DeskMailboxFacet =
    query.mailbox === "client" || query.mailbox === "portal"
      ? query.mailbox
      : "all";
  const view: TicketListView =
    query.view && VIEWS.has(query.view as TicketListView)
      ? (query.view as TicketListView)
      : user.role === "CS_EXECUTIVE"
        ? "mine"
        : "all";
  const work = query.work !== "0";
  const status =
    query.status && STATUSES.has(query.status as TicketStatus)
      ? (query.status as TicketStatus)
      : undefined;

  const mailboxes = await prisma.emailMailbox.findMany({
    select: { id: true, address: true },
  });
  const mailboxId =
    mailboxFacet === "all"
      ? undefined
      : mailboxes.find(
          (mailbox) =>
            mailboxPurpose(mailbox.address) ===
            (mailboxFacet === "portal" ? "PORTAL" : "CLIENT"),
        )?.id;

  const listFilter = {
    search: query.q?.trim() || undefined,
    status,
    mailboxId,
    actionable: work,
    view,
    cursor: query.cursor,
  };

  const listed = await listTicketsForUser(prisma, user, listFilter);
  const rows = listed.rows.map(toTicketRow);
  const countWhere = buildTicketListWhere(user, {
    mailboxId,
    actionable: work,
    view,
  });
  const now = new Date();
  const dueCutoff = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const [open, inProgress, resolved, slaCandidates, dueSoon] = await Promise.all([
    prisma.ticket.count({
      where: { ...countWhere, status: { in: ["NEW", "OPEN"] } },
    }),
    prisma.ticket.count({
      where: { ...countWhere, status: "IN_PROGRESS" },
    }),
    prisma.ticket.count({
      where: { ...countWhere, status: "RESOLVED" },
    }),
    prisma.ticket.findMany({
      where: { ...countWhere, status: { not: "CLOSED" } },
      select: {
        firstResponseDueAt: true,
        resolutionDueAt: true,
        firstRespondedAt: true,
        resolvedAt: true,
        slaPausedAt: true,
        slaPausedMs: true,
      },
    }),
    prisma.ticket.count({
      where: {
        ...countWhere,
        status: { in: ["NEW", "OPEN", "IN_PROGRESS", "PENDING_CUSTOMER"] },
        clientDueAt: { lte: dueCutoff },
      },
    }),
  ]);
  const breached = slaCandidates.filter((ticket) => {
    const sla = evaluateSla(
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
    return sla.firstResponseBreached || sla.resolutionBreached;
  }).length;

  const executives =
    user.role === "ADMIN" && view === "unassigned"
      ? await prisma.user.findMany({
          where: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
          include: {
            assignedTickets: {
              where: {
                ticket: {
                  actionable: true,
                  status: { not: "CLOSED" },
                },
              },
            },
          },
          orderBy: { name: "asc" },
        })
      : [];

  return (
    <SupportDeskView
      agents={executives.map((executive) => ({
        id: executive.id,
        name: executive.name,
        employeeId: executive.employeeId,
        assignedCount: executive.assignedTickets.length,
      }))}
      counts={{
        open,
        inProgress,
        resolved,
        breached,
        dueSoon,
      }}
      query={{
        mailbox: mailboxFacet,
        view,
        work,
        search: query.q,
        status: query.status,
      }}
      role={user.role}
      rows={rows}
    />
  );
}
