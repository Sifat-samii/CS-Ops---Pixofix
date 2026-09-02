import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader } from "../../../../components/page-header";
import { TicketViewsFilters } from "../../../../components/ticket-views-filters";
import { TicketViewsManager } from "../../../../components/ticket-views-manager";
import { TicketViewsRail } from "../../../../components/ticket-views-rail";
import { TicketViewsShell } from "../../../../components/ticket-views-shell";
import { TicketViewsWorkspace } from "../../../../components/ticket-views-workspace";
import { requiredRolesForPath } from "../../../../../lib/auth/authorization";
import { requireRole } from "../../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../../lib/prisma";
import { TICKET_VIEW_SORT_OPTIONS } from "../../../../../lib/tickets/domain/views";
import {
  listTicketsForView,
  listTicketViewsWithCounts,
} from "../../../../../lib/tickets/server/view-service";
import {
  buildCanonicalTicketViewsHref,
  buildTicketViewsHref,
  clampPageToRealPage,
  normalizeWorkOverrideForBaseView,
  parseTicketViewsSearchParams,
} from "./query";

export default async function TicketViewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const pathname = "/workspace/tickets";
  const actor = await requireRole(requiredRolesForPath(pathname));
  const prisma = getPrismaClient();

  const [viewsResult, mailboxes] = await Promise.all([
    listTicketViewsWithCounts(prisma, { actor }),
    prisma.emailMailbox.findMany({
      orderBy: { address: "asc" },
      select: { id: true, address: true },
    }),
  ]);

  const defaultViewSlug =
    actor.role === "ADMIN"
      ? (viewsResult.views.find((view) => view.slug === "all-open")?.slug ??
        viewsResult.views[0]?.slug ??
        "all-open")
      : (viewsResult.views.find((view) => view.slug === "my-open")?.slug ??
        viewsResult.views[0]?.slug ??
        "my-open");
  const parsed = parseTicketViewsSearchParams(query, {
    defaultViewSlug,
    mailboxIds: new Set(mailboxes.map((mailbox) => mailbox.id)),
    viewSlugs: new Set(viewsResult.views.map((view) => view.slug)),
  });
  const activeView =
    viewsResult.views.find((view) => view.slug === parsed.state.v) ??
    viewsResult.views[0];
  const normalizedWork = activeView
    ? normalizeWorkOverrideForBaseView(activeView.conditions.work, parsed.state.work)
    : parsed.state.work;
  const effectiveState = {
    ...parsed.state,
    work: normalizedWork,
  };
  if (parsed.changed || normalizedWork !== parsed.state.work) {
    redirect(buildCanonicalTicketViewsHref(effectiveState, defaultViewSlug));
  }

  const listed = await listTicketsForView(prisma, {
    actor,
    slug: effectiveState.v,
    overrides: {
      search: effectiveState.q,
      status: effectiveState.status,
      mailboxId: effectiveState.mailbox,
      work: effectiveState.work,
      priority: effectiveState.priority,
      tag: effectiveState.tag,
      sort: effectiveState.sort,
      page: effectiveState.page,
    },
  });
  const clampedPage = clampPageToRealPage({
    page: effectiveState.page,
    pageCount: listed.pageCount,
    total: listed.total,
  });
  if (clampedPage.changed) {
    redirect(
      buildCanonicalTicketViewsHref(effectiveState, defaultViewSlug, {
        page: clampedPage.page,
      }),
    );
  }

  const conditionAgents =
    actor.role === "ADMIN"
      ? await prisma.user.findMany({
          where: { accountStatus: "ACTIVE", role: { in: ["ADMIN", "CS_EXECUTIVE"] } },
          orderBy: { name: "asc" },
          select: { id: true, name: true, employeeId: true },
        })
      : [];
  const assignableAgents =
    actor.role === "ADMIN"
      ? await prisma.user.findMany({
          where: { accountStatus: "ACTIVE", role: "CS_EXECUTIVE" },
          orderBy: { name: "asc" },
          select: { id: true, name: true, employeeId: true },
        })
      : [];
  const agentsForBulkAssign =
    actor.role === "ADMIN"
      ? assignableAgents.map((agent) => ({
          id: agent.id,
          name: agent.name,
          employeeId: agent.employeeId,
        }))
      : [];

  const hasNarrowing = Boolean(
    effectiveState.q ||
      effectiveState.status ||
      effectiveState.mailbox ||
      effectiveState.work ||
      effectiveState.priority ||
      effectiveState.tag,
  );
  const emptyMessage = hasNarrowing
    ? "No tickets match the current filters. Clear one or more filters and try again."
    : "No tickets in this view yet.";

  return (
    <>
      <PageHeader kicker="Workspace" title="Ticket Management" />
      <TicketViewsShell
        footer={
          <div className="flex items-center justify-between">
            <span>
              Page {listed.page} of {Math.max(1, listed.pageCount)}
            </span>
            <div className="flex gap-2">
              {listed.page > 1 ? (
                <Link
                  className="ui-btn h-8 px-2.5 text-xs"
                  href={buildTicketViewsHref(effectiveState, { page: listed.page - 1 })}
                >
                  Previous
                </Link>
              ) : (
                <span className="ui-btn h-8 px-2.5 text-xs opacity-50">Previous</span>
              )}
              {listed.pageCount > listed.page ? (
                <Link
                  className="ui-btn h-8 px-2.5 text-xs"
                  href={buildTicketViewsHref(effectiveState, { page: listed.page + 1 })}
                >
                  Next
                </Link>
              ) : (
                <span className="ui-btn h-8 px-2.5 text-xs opacity-50">Next</span>
              )}
            </div>
          </div>
        }
        manage={
          actor.role === "ADMIN" ? (
            <TicketViewsManager
              agents={conditionAgents.map((agent) => ({
                id: agent.id,
                name: agent.name,
                employeeId: agent.employeeId,
              }))}
              mailboxes={mailboxes}
              views={viewsResult.views}
            />
          ) : undefined
        }
        rail={
          <TicketViewsRail role={actor.role} state={effectiveState} views={viewsResult.views} />
        }
        table={
          <TicketViewsWorkspace
            agents={actor.role === "ADMIN" ? agentsForBulkAssign : []}
            emptyMessage={emptyMessage}
            role={actor.role}
            rows={listed.rows}
            showTagControls={true}
            viewerId={actor.id}
          />
        }
        title={activeView?.name ?? "Ticket Views"}
        toolbar={
          <div className="space-y-2">
            <TicketViewsFilters
              mailboxes={mailboxes}
              state={effectiveState}
              workScope={activeView?.conditions.work ?? "WORK_ONLY"}
            />
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted">Sort</span>
              <Link
                aria-current={effectiveState.sort === undefined ? "page" : undefined}
                className={sortChipClass(effectiveState.sort === undefined)}
                href={buildTicketViewsHref(effectiveState, { sort: undefined })}
              >
                Saved default
              </Link>
              {TICKET_VIEW_SORT_OPTIONS.map((sort) => (
                <Link
                  aria-current={effectiveState.sort === sort.value ? "page" : undefined}
                  className={sortChipClass(effectiveState.sort === sort.value)}
                  href={buildTicketViewsHref(effectiveState, { sort: sort.value })}
                  key={sort.value}
                >
                  {sort.label}
                </Link>
              ))}
              <Link
                className="px-2 py-1 text-xs text-muted hover:text-text-primary"
                href={buildTicketViewsHref(effectiveState, {
                  q: undefined,
                  status: undefined,
                  priority: undefined,
                  mailbox: undefined,
                  work: undefined,
                  sort: undefined,
                  tag: undefined,
                })}
              >
                Clear filters
              </Link>
            </div>
          </div>
        }
        total={listed.total}
      />
    </>
  );
}

function sortChipClass(active: boolean): string {
  return active
    ? "rounded-md bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent"
    : "rounded-md px-2.5 py-1 text-xs text-muted hover:bg-hover-fill hover:text-text-primary";
}
