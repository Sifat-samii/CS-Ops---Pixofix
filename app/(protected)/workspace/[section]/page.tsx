import { ComingLater } from "../../../components/coming-later";
import { FileManagerView } from "../../../components/file-manager";
import { PageHeader } from "../../../components/page-header";
import {
  AssignmentView,
  SupportDeskView,
} from "../../../components/workspace-pages";
import { TicketTable } from "../../../components/ticket-table";
import { requiredRolesForPath } from "../../../../lib/auth/authorization";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { evaluateSla } from "../../../../lib/tickets/domain/sla";
import type { TicketStatus } from "../../../../lib/tickets/domain/status";
import { toTicketRow } from "../../../../lib/tickets/server/presenters";
import { listTicketsForUser } from "../../../../lib/tickets/server/ticket-service";

const TITLES: Record<string, string> = {
  "support-desk": "Support Desk",
  assignment: "Assignment",
  "assigned-task": "Assigned Task",
  tickets: "Ticket Management",
  files: "Upload / Download",
};

const STATUSES = new Set<TicketStatus>([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "PENDING_CUSTOMER",
  "RESOLVED",
  "CLOSED",
]);

export default async function WorkspaceSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { section } = await params;
  const query = await searchParams;
  const pathname = `/workspace/${section}`;
  const user = await requireRole(requiredRolesForPath(pathname));
  const prisma = getPrismaClient();

  if (section === "files") {
    return <FileManagerView />;
  }

  const status = query.status && STATUSES.has(query.status as TicketStatus)
    ? (query.status as TicketStatus)
    : undefined;
  const listed = await listTicketsForUser(prisma, user, {
    search: query.q?.trim() || undefined,
    status,
  });
  const tickets = listed.rows;
  const rows = tickets.map(toTicketRow);

  if (section === "support-desk") {
    return (
      <SupportDeskView
        counts={{
          open: tickets.filter(
            (ticket) => ticket.status === "OPEN" || ticket.status === "NEW",
          ).length,
          inProgress: tickets.filter((ticket) => ticket.status === "IN_PROGRESS")
            .length,
          resolved: tickets.filter((ticket) => ticket.status === "RESOLVED")
            .length,
          breached: tickets.filter((ticket) => {
            const sla = evaluateSla(
              {
                firstResponseDueAt: ticket.firstResponseDueAt,
                resolutionDueAt: ticket.resolutionDueAt,
                firstRespondedAt: ticket.firstRespondedAt,
                resolvedAt: ticket.resolvedAt,
                pausedAt: ticket.slaPausedAt,
                pausedMs: ticket.slaPausedMs,
              },
              new Date(),
            );
            return sla.firstResponseBreached || sla.resolutionBreached;
          }).length,
        }}
        rows={rows}
        search={query.q}
        status={query.status}
      />
    );
  }

  if (section === "assigned-task") {
    return (
      <section>
        <PageHeader
          kicker="Workspace"
          subtitle="Tickets currently assigned to you."
          title="Assigned Task"
        />
        <TicketTable
          emptyMessage="You have no assigned tickets."
          rows={rows}
        />
      </section>
    );
  }

  if (section === "tickets") {
    return (
      <section>
        <PageHeader
          kicker="Workspace"
          subtitle="Full lifecycle view of support tickets you can access."
          title="Ticket Management"
        />
        <TicketTable
          emptyMessage="No tickets match your current access."
          rows={rows}
        />
      </section>
    );
  }

  if (section === "assignment") {
    const executives = await prisma.user.findMany({
      where: { role: "CS_EXECUTIVE", accountStatus: "ACTIVE" },
      include: { assignedTickets: true },
      orderBy: { name: "asc" },
    });
    return (
      <AssignmentView
        agents={executives.map((executive) => ({
          id: executive.id,
          name: executive.name,
          employeeId: executive.employeeId,
          assignedCount: executive.assignedTickets.length,
        }))}
        unassigned={rows.filter((row) => !row.assigneeName)}
      />
    );
  }

  return <ComingLater title={TITLES[section] ?? "Protected workspace"} />;
}
