import { Prisma, type PrismaClient, type TicketView } from "../../../generated/prisma/client";
import { AuthorizationError } from "../../auth/guards";
import type { AppRole } from "../../auth/authorization";
import type { TicketPriority } from "../domain/priority";
import type { TicketStatus } from "../domain/status";
import type { TicketRow } from "../domain/ticket-row";
import {
  SYSTEM_TICKET_VIEWS,
  conditionsToFilter,
  isReservedTicketViewSlug,
  orderedSystemViewsForRole,
  parsePersistedTicketViewConditions,
  parseTicketViewConditions,
  parseTicketViewSort,
  sortOrderBy,
  systemViewConditionsForRole,
  type TicketViewConditions,
  type TicketViewRailGroup,
  type TicketViewSort,
  type TicketViewWorkScope,
} from "../domain/views";
import {
  buildTicketListWhere,
  listFirstWorkTicketIdsSince,
  listReadCursorsForTickets,
  ticketListInclude,
  type TicketActor,
  type TicketListFilter,
} from "./ticket-service";
import { toTicketRow } from "./presenters";

const MAX_VIEW_FANOUT = 40;
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 25;

const SYSTEM_BY_SLUG = new Map<string, (typeof SYSTEM_TICKET_VIEWS)[number]>(
  SYSTEM_TICKET_VIEWS.map((view) => [view.slug, view] as const),
);
const MAX_CUSTOM_VIEWS = Math.max(
  0,
  MAX_VIEW_FANOUT - SYSTEM_TICKET_VIEWS.length,
);

export type TicketViewTableOverrides = {
  search?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  mailboxId?: string;
  work?: TicketViewWorkScope;
  tag?: string;
  sort?: TicketViewSort | string;
  page?: number;
  pageSize?: number;
};

export type TicketViewItem = {
  kind: "SYSTEM" | "CUSTOM";
  id: string;
  slug: string;
  name: string;
  description: string;
  sort: TicketViewSort;
  adminOnly: boolean;
  railGroup: TicketViewRailGroup;
  conditions: TicketViewConditions;
};

export type TicketViewWithCount = TicketViewItem & {
  baseCount: number;
};

export type ResolvedTicketView = {
  view: TicketViewItem;
  baseFilter: TicketListFilter;
  effectiveFilter: TicketListFilter;
  sort: TicketViewSort;
  page: number;
  pageSize: number;
};

export async function listTicketViews(
  prisma: PrismaClient,
  input: { actor: TicketActor },
): Promise<TicketViewItem[]> {
  requireReader(input.actor);
  const ticketSystem = orderedSystemViewsForRole(input.actor.role, "TICKET").map(
    (view) => toSystemItem(view, input.actor.role),
  );
  const noiseSystem = orderedSystemViewsForRole(input.actor.role, "NOISE").map(
    (view) => toSystemItem(view, input.actor.role),
  );
  const customLimit = Math.max(
    0,
    MAX_VIEW_FANOUT - ticketSystem.length - noiseSystem.length,
  );
  const customViews = await listCustomViews(prisma, input.actor, customLimit);
  return [...ticketSystem, ...customViews, ...noiseSystem];
}

export async function listTicketViewsWithCounts(
  prisma: PrismaClient,
  input: { actor: TicketActor },
): Promise<{ views: TicketViewWithCount[] }> {
  const views = await listTicketViews(prisma, input);
  const withCounts = await Promise.all(
    views.map(async (view) => {
      const baseFilter = await materializeListFilter(
        prisma,
        viewFilterToListFilter(conditionsToFilter(view.conditions), {
          actor: input.actor,
        }),
      );
      const total = await prisma.ticket.count({
        where: buildTicketListWhere(input.actor, baseFilter),
      });
      return { ...view, baseCount: total };
    }),
  );
  return { views: withCounts };
}

export async function resolveTicketView(
  prisma: PrismaClient,
  input: { actor: TicketActor; slug?: string; overrides?: TicketViewTableOverrides },
): Promise<ResolvedTicketView> {
  requireReader(input.actor);
  const view = await resolveViewBySlug(prisma, input.actor, input.slug);
  const baseFilter = await materializeListFilter(
    prisma,
    viewFilterToListFilter(conditionsToFilter(view.conditions), {
      actor: input.actor,
    }),
  );
  const effectiveFilter = applyOverrides(baseFilter, input.overrides);
  const page = clampPositiveInt(input.overrides?.page, 1);
  const pageSize = clampRange(input.overrides?.pageSize, 1, MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE);
  return {
    view,
    baseFilter,
    effectiveFilter,
    sort: safeSort(input.overrides?.sort, view.sort),
    page,
    pageSize,
  };
}

export async function listTicketsForView(
  prisma: PrismaClient,
  input: { actor: TicketActor; slug?: string; overrides?: TicketViewTableOverrides },
): Promise<{
  view: TicketViewItem;
  rows: TicketRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}> {
  const resolved = await resolveTicketView(prisma, input);
  const where = buildTicketListWhere(input.actor, resolved.effectiveFilter);
  const [total, pageRows] = await prisma.$transaction([
    prisma.ticket.count({ where }),
    prisma.ticket.findMany({
      where,
      include: ticketListInclude,
      orderBy: sortOrderBy(resolved.sort) as never,
      skip: (resolved.page - 1) * resolved.pageSize,
      take: resolved.pageSize,
    }),
  ]);
  const readMap = await listReadCursorsForTickets(
    prisma,
    {
      userId: input.actor.id,
      ticketIds: pageRows.map((ticket) => ticket.id),
    },
  );

  return {
    view: resolved.view,
    rows: pageRows.map((ticket) =>
      toTicketRow(ticket, {
        lastReadAt: readMap.get(ticket.id) ?? null,
      }),
    ),
    total,
    page: resolved.page,
    pageSize: resolved.pageSize,
    pageCount: total === 0 ? 0 : Math.ceil(total / resolved.pageSize),
  };
}

export async function createTicketView(
  prisma: PrismaClient,
  input: {
    actor: TicketActor;
    slug: string;
    name: string;
    description?: string | null;
    conditions: unknown;
    sort?: unknown;
    adminOnly?: boolean;
  },
): Promise<TicketViewItem> {
  requireAdmin(input.actor);
  const slug = normalizeSlug(input.slug);
  if (isReservedTicketViewSlug(slug)) {
    throw new Error("This name is reserved for a system view.");
  }
  const conditions = parseTicketViewConditions(input.conditions);
  const sort = parseTicketViewSort(input.sort);
  const name = requiredText(input.name, "Add a ticket view name.");
  const description = optionalText(input.description);

  const created = await prisma.$transaction(async (transaction) => {
    await transaction.$executeRawUnsafe(
      'LOCK TABLE "TicketView" IN SHARE ROW EXCLUSIVE MODE',
    );

    const existing = await transaction.ticketView.findUnique({ where: { slug } });
    if (existing) {
      throw new Error("A view with this name already exists. Try a different one.");
    }

    const count = await transaction.ticketView.count();
    if (count >= MAX_CUSTOM_VIEWS) {
      throw new Error("Ticket view limit reached.");
    }

    const maxPosition = await transaction.ticketView.aggregate({
      _max: { position: true },
    });
    try {
      return await transaction.ticketView.create({
        data: {
          slug,
          name,
          description,
          conditions,
          sort,
          adminOnly: input.adminOnly ?? false,
          position: (maxPosition._max.position ?? -1) + 1,
          createdById: input.actor.id,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new Error("A view with this name already exists. Try a different one.");
      }
      throw error;
    }
  });
  return toCustomItemOrThrow(created, input.actor);
}

export async function updateTicketView(
  prisma: PrismaClient,
  input: {
    actor: TicketActor;
    id: string;
    name?: string;
    description?: string | null;
    conditions?: unknown;
    sort?: unknown;
    adminOnly?: boolean;
  },
): Promise<TicketViewItem> {
  requireAdmin(input.actor);
  const existing = await prisma.ticketView.findUnique({ where: { id: input.id } });
  if (!existing) {
    throw new Error("Ticket view not found.");
  }
  const conditions =
    input.conditions === undefined
      ? parsePersistedTicketViewConditions(existing.conditions)
      : parseTicketViewConditions(input.conditions);
  const sort =
    input.sort === undefined ? existing.sort : parseTicketViewSort(input.sort);
  const updated = await prisma.ticketView.update({
    where: { id: input.id },
    data: {
      name:
        input.name === undefined
          ? existing.name
          : requiredText(input.name, "Add a ticket view name."),
      description:
        input.description === undefined
          ? existing.description
          : optionalText(input.description),
      conditions,
      sort,
      adminOnly: input.adminOnly ?? existing.adminOnly,
    },
  });
  return toCustomItemOrThrow(updated, input.actor);
}

export async function deleteTicketView(
  prisma: PrismaClient,
  input: { actor: TicketActor; id: string },
): Promise<void> {
  requireAdmin(input.actor);
  const existing = await prisma.ticketView.findUnique({ where: { id: input.id } });
  if (!existing) {
    throw new Error("Ticket view not found.");
  }
  await prisma.ticketView.delete({ where: { id: input.id } });
}

export async function reorderTicketViews(
  prisma: PrismaClient,
  input: { actor: TicketActor; idsInOrder: string[] },
): Promise<void> {
  requireAdmin(input.actor);
  const unique = [...new Set(input.idsInOrder)];
  await prisma.$transaction(
    unique.map((id, index) =>
      prisma.ticketView.update({
        where: { id },
        data: { position: index },
      }),
    ),
  );
}

async function resolveViewBySlug(
  prisma: PrismaClient,
  actor: TicketActor,
  slug: string | undefined,
): Promise<TicketViewItem> {
  const resolvedSlug = (slug ?? defaultSlugForRole(actor.role)).trim().toLowerCase();
  const system = SYSTEM_BY_SLUG.get(resolvedSlug);
  if (system) {
    if (!system.visibleTo.includes(actor.role)) {
      throw new Error("Ticket view is inaccessible.");
    }
    return toSystemItem(system, actor.role);
  }

  const custom = await prisma.ticketView.findUnique({ where: { slug: resolvedSlug } });
  if (!custom) {
    throw new Error("Ticket view not found.");
  }
  if (custom.adminOnly && actor.role !== "ADMIN") {
    throw new Error("Ticket view is inaccessible.");
  }
  try {
    return toCustomItemOrThrow(custom, actor);
  } catch (error) {
    if (error instanceof Error && /inaccessible/.test(error.message)) {
      throw error;
    }
    throw new Error("Ticket view is invalid.");
  }
}

async function listCustomViews(
  prisma: PrismaClient,
  actor: TicketActor,
  limit: number,
): Promise<TicketViewItem[]> {
  if (limit <= 0) {
    return [];
  }
  const rows = await prisma.ticketView.findMany({
    where: actor.role === "ADMIN" ? undefined : { adminOnly: false },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: limit,
  });
  const items: TicketViewItem[] = [];
  for (const row of rows) {
    if (isReservedTicketViewSlug(row.slug)) {
      continue;
    }
    try {
      items.push(toCustomItemOrThrow(row, actor));
    } catch {
      continue;
    }
  }
  return items;
}

function toSystemItem(
  view: (typeof SYSTEM_TICKET_VIEWS)[number],
  role: AppRole,
): TicketViewItem {
  return {
    kind: "SYSTEM",
    id: `system:${view.slug}`,
    slug: view.slug,
    name: view.name,
    description: view.description,
    sort: "NEWEST",
    adminOnly: view.adminOnly,
    railGroup: view.railGroup,
    conditions: systemViewConditionsForRole(view, role),
  };
}

function toCustomItemOrThrow(view: TicketView, actor: TicketActor): TicketViewItem {
  const conditions = parsePersistedTicketViewConditions(view.conditions);
  assertActorMayUseConditions(actor, conditions);
  return {
    kind: "CUSTOM",
    id: view.id,
    slug: view.slug,
    name: view.name,
    description: view.description ?? "",
    sort: view.sort,
    adminOnly: view.adminOnly,
    railGroup: "TICKET",
    conditions,
  };
}

function assertActorMayUseConditions(
  actor: TicketActor,
  conditions: TicketViewConditions,
): void {
  if (actor.role !== "CS_EXECUTIVE") {
    return;
  }
  if (
    conditions.assignmentScope !== "ME" &&
    conditions.assignmentScope !== "FOLLOWING"
  ) {
    throw new Error("Ticket view is inaccessible.");
  }
  if (conditions.assigneeId && conditions.assigneeId !== actor.id) {
    throw new Error("Ticket view is inaccessible.");
  }
}

function viewFilterToListFilter(
  viewFilter: ReturnType<typeof conditionsToFilter>,
  input: { actor: TicketActor },
): TicketListFilter {
  return {
    view:
      viewFilter.assignmentScope === "UNASSIGNED"
        ? "unassigned"
        : viewFilter.assignmentScope === "ME"
          ? "mine"
          : viewFilter.assignmentScope === "FOLLOWING"
            ? "following"
            : "all",
    actionable: viewFilter.actionable,
    includeNoise: viewFilter.includeNoise,
    statuses: viewFilter.statusIn,
    priorities: viewFilter.priorityIn,
    categories: viewFilter.categoryIn,
    mailboxIds: viewFilter.mailboxIdIn,
    assigneeId:
      viewFilter.assignmentScope === "ME"
        ? input.actor.id
        : viewFilter.assignmentScope === "FOLLOWING"
          ? undefined
          : viewFilter.assigneeId,
    clientIds: viewFilter.clientIds,
    tagsAny: viewFilter.tagsAny,
    tagsAll: viewFilter.tagsAll,
    needsFirstResponse: viewFilter.firstRespondedAtNull === true,
    dueBefore: viewFilter.clientDueAtLte,
    createdAtGte: viewFilter.createdAtGte,
    firstTicketClientSince: viewFilter.firstTicketClientSince,
    releasedUnassigned: viewFilter.releasedUnassigned === true,
    workstream: viewFilter.workstream,
  };
}

async function materializeListFilter(
  prisma: PrismaClient,
  filter: TicketListFilter,
): Promise<TicketListFilter> {
  if (!filter.firstTicketClientSince) {
    return filter;
  }
  const ticketIds = await listFirstWorkTicketIdsSince(
    prisma,
    filter.firstTicketClientSince,
  );
  return { ...filter, ticketIds };
}

function applyOverrides(
  base: TicketListFilter,
  overrides: TicketViewTableOverrides | undefined,
): TicketListFilter {
  if (!overrides) {
    return base;
  }
  const next: TicketListFilter = { ...base };

  if (overrides.search) {
    next.search = overrides.search;
  }
  if (overrides.status) {
    next.statuses = intersectOrSet(next.statuses, [overrides.status]);
  }
  if (overrides.priority) {
    next.priorities = intersectOrSet(next.priorities, [overrides.priority]);
  }
  if (overrides.mailboxId) {
    next.mailboxIds = intersectOrSet(next.mailboxIds, [overrides.mailboxId]);
  }
  if (overrides.tag) {
    next.tagsAll = dedupe([...(next.tagsAll ?? []), overrides.tag]);
  }
  if (overrides.work) {
    applyWorkOverride(next, overrides.work);
  }
  return next;
}

function applyWorkOverride(
  filter: TicketListFilter,
  override: TicketViewWorkScope,
): void {
  const baseScope = inferWorkScope(filter);
  if (baseScope === "BOTH") {
    if (override === "BOTH") {
      return;
    }
    if (override === "WORK_ONLY") {
      filter.includeNoise = false;
      filter.actionable = true;
      return;
    }
    filter.includeNoise = false;
    filter.actionable = false;
    return;
  }
  if (baseScope === "WORK_ONLY") {
    if (override !== "WORK_ONLY") {
      return;
    }
    filter.includeNoise = false;
    filter.actionable = true;
    return;
  }
  if (override !== "NOISE_ONLY") {
    return;
  }
  filter.includeNoise = false;
  filter.actionable = false;
}

function intersectOrSet<T extends string>(
  source: readonly T[] | undefined,
  incoming: readonly T[],
): T[] {
  if (!source || source.length === 0) {
    return [...incoming];
  }
  const set = new Set(source);
  return incoming.filter((entry) => set.has(entry));
}

function dedupe<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function safeSort(input: unknown, fallback: TicketViewSort): TicketViewSort {
  if (input === undefined || input === null || input === "") {
    return fallback;
  }
  try {
    return parseTicketViewSort(input);
  } catch {
    return fallback;
  }
}

function inferWorkScope(filter: TicketListFilter): TicketViewWorkScope {
  if (filter.includeNoise && filter.actionable === undefined) {
    return "BOTH";
  }
  if (filter.actionable === false) {
    return "NOISE_ONLY";
  }
  return "WORK_ONLY";
}

function clampPositiveInt(input: number | undefined, fallback: number): number {
  if (!Number.isFinite(input)) {
    return fallback;
  }
  return Math.max(1, Math.trunc(input as number));
}

function clampRange(
  input: number | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(input)) {
    return fallback;
  }
  const value = Math.trunc(input as number);
  return Math.min(Math.max(value, min), max);
}

function normalizeSlug(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(normalized)) {
    throw new Error("Use letters, numbers, and hyphens for view slug.");
  }
  return normalized;
}

function requiredText(value: string, message: string): string {
  const text = value.trim();
  if (!text) {
    throw new Error(message);
  }
  return text;
}

function optionalText(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text ? text : null;
}

function defaultSlugForRole(role: AppRole): string {
  return role === "ADMIN" ? "all-open" : "my-open";
}

function requireReader(actor: TicketActor): void {
  if (actor.role !== "ADMIN" && actor.role !== "CS_EXECUTIVE") {
    throw new AuthorizationError("FORBIDDEN");
  }
}

function requireAdmin(actor: TicketActor): void {
  if (actor.role !== "ADMIN") {
    throw new AuthorizationError("FORBIDDEN");
  }
}
