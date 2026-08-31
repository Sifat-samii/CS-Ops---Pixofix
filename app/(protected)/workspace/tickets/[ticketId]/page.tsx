import { notFound } from "next/navigation";

import { TicketDetailView } from "../../../../components/ticket-detail-workspace";
import { requireUser } from "../../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../../lib/prisma";
import { isUnavailableTicketError } from "../../../../../lib/tickets/server/ticket-service";
import { loadTicketDetailWorkspace } from "../../../../../lib/tickets/server/ticket-detail";

export default async function TicketDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ ticketId: string }>;
  searchParams: Promise<{ nba?: string }>;
}) {
  const { ticketId } = await params;
  const { nba } = await searchParams;
  const user = await requireUser();
  let workspace;
  try {
    workspace = await loadTicketDetailWorkspace(
      getPrismaClient(),
      ticketId,
      user,
    );
  } catch (error) {
    if (isUnavailableTicketError(error)) {
      notFound();
    }
    throw error;
  }
  return <TicketDetailView nba={nba} workspace={workspace} />;
}
