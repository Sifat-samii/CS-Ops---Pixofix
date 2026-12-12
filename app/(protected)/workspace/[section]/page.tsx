import { redirect } from "next/navigation";

import { ComingLater } from "../../../components/coming-later";
import { DeskPlayView } from "../../../components/desk-play";
import { FileManagerView } from "../../../components/file-manager";
import { MessagesWorkspace } from "../../../components/messages-workspace";
import { ReplyTemplatesAdmin } from "../../../components/reply-templates-admin";
import { requiredRolesForPath } from "../../../../lib/auth/authorization";
import { requireRole } from "../../../../lib/auth/guards";
import { listPeople, listRail } from "../../../../lib/messages/server/message-service";
import { getPrismaClient } from "../../../../lib/prisma";
import { loadDeskPlay } from "../../../../lib/tickets/server/dashboard";
import { listAllReplyTemplates } from "../../../../lib/tickets/server/reply-templates";
import type { TicketListView } from "../../../../lib/tickets/server/ticket-service";

const TITLES: Record<string, string> = {
  "support-desk": "Support Desk",
  files: "Upload / Download",
  messages: "Messages",
  templates: "Reply Templates",
};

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
    layout?: string;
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

  if (section === "assigned-task") {
    redirect("/workspace/support-desk?view=mine");
  }

  if (section === "files") {
    return <FileManagerView />;
  }

  if (section === "templates") {
    const [templates, mailboxes] = await Promise.all([
      listAllReplyTemplates(prisma),
      prisma.emailMailbox.findMany({ select: { id: true, address: true } }),
    ]);
    return <ReplyTemplatesAdmin mailboxes={mailboxes} templates={templates} />;
  }

  if (section === "messages") {
    const [rail, people] = await Promise.all([
      listRail(prisma, { actor: user }),
      listPeople(prisma, { actor: user }),
    ]);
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

  const view: TicketListView =
    query.view && VIEWS.has(query.view as TicketListView)
      ? (query.view as TicketListView)
      : user.role === "CS_EXECUTIVE"
        ? "mine"
        : "all";

  const play = await loadDeskPlay(prisma, user);

  return <DeskPlayView play={play} role={user.role} view={view} />;
}
