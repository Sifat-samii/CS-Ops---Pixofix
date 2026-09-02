import { z } from "zod";

import type { AppRole } from "../../auth/authorization";
import { TICKET_CATEGORIES, type TicketCategory } from "./category";
import { TICKET_PRIORITIES, type TicketPriority } from "./priority";
import { TICKET_STATUSES, type TicketStatus } from "./status";
import {
  CLIENT_SUPPORT_WORKSTREAM,
  ORDER_DESK_WORKSTREAM,
  TICKET_WORKSTREAMS,
  type TicketWorkstream,
} from "./workstream";

export const TICKET_VIEW_SORTS = [
  "NEWEST",
  "OLDEST",
  "LAST_ACTIVITY",
  "FIRST_RESPONSE_DUE",
  "PRIORITY_HIGH",
] as const;

export type TicketViewSort = (typeof TICKET_VIEW_SORTS)[number];

export const TICKET_VIEW_SORT_OPTIONS: ReadonlyArray<{
  value: TicketViewSort;
  label: string;
}> = [
  { value: "NEWEST", label: "Newest first" },
  { value: "OLDEST", label: "Oldest first" },
  { value: "LAST_ACTIVITY", label: "Last activity" },
  { value: "FIRST_RESPONSE_DUE", label: "First response due" },
  { value: "PRIORITY_HIGH", label: "Priority high to low" },
];

const ticketViewSortSchema = z.enum(TICKET_VIEW_SORTS);

export function parseTicketViewSort(input: unknown): TicketViewSort {
  if (input === undefined || input === null || input === "") {
    return "NEWEST";
  }
  const parsed = ticketViewSortSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Choose a valid ticket view sort.");
  }
  return parsed.data;
}

export type TicketViewAssignmentScope = "ALL" | "UNASSIGNED" | "ME" | "FOLLOWING";
export type TicketViewWorkScope = "WORK_ONLY" | "NOISE_ONLY" | "BOTH";

const ticketStatusSchema = z.enum(TICKET_STATUSES);
const ticketPrioritySchema = z.enum(TICKET_PRIORITIES);
const ticketCategorySchema = z.enum(TICKET_CATEGORIES);

const ACTIONABLE_STATUSES: readonly TicketStatus[] = [
  "NEW",
  "OPEN",
  "PENDING_CUSTOMER",
  "ON_HOLD",
];

const ticketViewConditionsShape = {
  statuses: z.array(ticketStatusSchema).min(1).optional(),
  priorities: z.array(ticketPrioritySchema).min(1).optional(),
  categories: z.array(ticketCategorySchema).min(1).optional(),
  mailboxIds: z.array(z.string().trim().min(1)).min(1).optional(),
  assigneeId: z.string().trim().min(1).optional(),
  clientIds: z.array(z.string().trim().min(1)).min(1).optional(),
  tagsAny: z.array(z.string().trim().min(1)).min(1).optional(),
  tagsAll: z.array(z.string().trim().min(1)).min(1).optional(),
  assignmentScope: z.enum(["ALL", "UNASSIGNED", "ME", "FOLLOWING"]).default("ALL"),
  work: z.enum(["WORK_ONLY", "NOISE_ONLY", "BOTH"]).default("WORK_ONLY"),
  needsFirstResponse: z.boolean().default(false),
  dueInHours: z.number().int().positive().max(168).optional(),
  createdWithinHours: z.number().int().positive().max(168).optional(),
  firstTicketClientDays: z.number().int().positive().max(365).optional(),
  releasedUnassigned: z.boolean().optional(),
  workstream: z.enum(TICKET_WORKSTREAMS).optional(),
};

function validateNeedsFirstResponse(
  conditions: z.output<z.ZodObject<typeof ticketViewConditionsShape>>,
  context: z.RefinementCtx,
) {
  if (conditions.needsFirstResponse && conditions.work === "NOISE_ONLY") {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["work"],
      message: "Needs first response cannot be used with noise-only scope.",
    });
  }
  if (
    conditions.needsFirstResponse &&
    conditions.statuses &&
    !conditions.statuses.some((status) => ACTIONABLE_STATUSES.includes(status))
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["statuses"],
      message: "Choose at least one live status when first response is required.",
    });
  }
}

export const ticketViewConditionsSchema = z
  .object(ticketViewConditionsShape)
  .superRefine(validateNeedsFirstResponse)
  .strict();

export const persistedTicketViewConditionsSchema = z
  .object({
    ...ticketViewConditionsShape,
  })
  .superRefine(validateNeedsFirstResponse)
  .strip();

export type TicketViewConditions = z.output<typeof ticketViewConditionsSchema>;

export function parseTicketViewConditions(input: unknown): TicketViewConditions {
  const parsed = ticketViewConditionsSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Use valid ticket view conditions.");
  }
  return parsed.data;
}

export function parsePersistedTicketViewConditions(
  input: unknown,
): TicketViewConditions {
  const parsed = persistedTicketViewConditionsSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Use valid ticket view conditions.");
  }
  return parsed.data;
}

export type TicketViewFilter = {
  workstream?: TicketWorkstream;
  includeNoise: boolean;
  actionable?: boolean;
  assignmentScope: TicketViewAssignmentScope;
  statusIn?: TicketStatus[];
  priorityIn?: TicketPriority[];
  categoryIn?: TicketCategory[];
  mailboxIdIn?: string[];
  assigneeId?: string;
  clientIds?: string[];
  tagsAny?: string[];
  tagsAll?: string[];
  firstRespondedAtNull?: true;
  clientDueAtLte?: Date;
  createdAtGte?: Date;
  firstTicketClientSince?: Date;
  releasedUnassigned?: true;
};

export function conditionsToFilter(
  rawConditions: unknown,
  options: { now?: Date } = {},
): TicketViewFilter {
  const conditions = parsePersistedTicketViewConditions(rawConditions);
  const now = options.now ?? new Date();

  const filter: TicketViewFilter = {
    includeNoise: false,
    assignmentScope: conditions.assignmentScope,
    statusIn: dedupe(conditions.statuses),
    priorityIn: dedupe(conditions.priorities),
    categoryIn: dedupe(conditions.categories),
    mailboxIdIn: dedupe(conditions.mailboxIds),
    assigneeId: conditions.assigneeId,
    clientIds: dedupe(conditions.clientIds),
    tagsAny: dedupe(conditions.tagsAny),
    tagsAll: dedupe(conditions.tagsAll),
  };

  if (conditions.work === "WORK_ONLY") {
    filter.actionable = true;
  } else if (conditions.work === "NOISE_ONLY") {
    filter.actionable = false;
  } else {
    filter.includeNoise = true;
  }

  if (conditions.needsFirstResponse) {
    filter.actionable = true;
    filter.firstRespondedAtNull = true;
    filter.statusIn = intersectStatuses(filter.statusIn, ACTIONABLE_STATUSES);
  }

  if (typeof conditions.dueInHours === "number") {
    filter.clientDueAtLte = new Date(
      now.getTime() + conditions.dueInHours * 60 * 60 * 1000,
    );
  }

  if (typeof conditions.createdWithinHours === "number") {
    filter.createdAtGte = new Date(
      now.getTime() - conditions.createdWithinHours * 60 * 60 * 1000,
    );
  }

  if (typeof conditions.firstTicketClientDays === "number") {
    filter.firstTicketClientSince = new Date(
      now.getTime() - conditions.firstTicketClientDays * 24 * 60 * 60 * 1000,
    );
  }

  if (conditions.releasedUnassigned === true) {
    filter.releasedUnassigned = true;
  }

  if (conditions.workstream) {
    filter.workstream = conditions.workstream;
  }

  return filter;
}

type SortDirection = "asc" | "desc";

export type TicketOrderBy = Readonly<
  Record<string, SortDirection | { sort: SortDirection; nulls?: "first" | "last" }>
>;

export function sortOrderBy(sort: TicketViewSort): readonly TicketOrderBy[] {
  switch (sort) {
    case "OLDEST":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "LAST_ACTIVITY":
      return [{ updatedAt: "desc" }, { id: "desc" }];
    case "FIRST_RESPONSE_DUE":
      return [
        { firstResponseDueAt: { sort: "asc", nulls: "last" } },
        { id: "asc" },
      ];
    case "PRIORITY_HIGH":
      return [{ priority: "asc" }, { id: "desc" }];
    case "NEWEST":
    default:
      return [{ createdAt: "desc" }, { id: "desc" }];
  }
}

type SystemTicketViewSlug =
  | "all-open"
  | "unassigned"
  | "client-mail"
  | "portal-mail"
  | "new-clients"
  | "resolved"
  | "released"
  | "my-open"
  | "my-pending"
  | "my-resolved"
  | "following"
  | "noise-emails";

export type TicketViewRailGroup = "TICKET" | "NOISE";

export type SystemTicketView = {
  slug: SystemTicketViewSlug;
  name: string;
  description: string;
  adminOnly: boolean;
  railGroup: TicketViewRailGroup;
  visibleTo: readonly AppRole[];
  conditions: TicketViewConditions;
};

const ADMIN_TICKET_RAIL_SLUGS: readonly SystemTicketViewSlug[] = [
  "all-open",
  "unassigned",
  "client-mail",
  "portal-mail",
  "new-clients",
  "resolved",
  "released",
  "my-open",
  "my-pending",
  "my-resolved",
];

const EXECUTIVE_TICKET_RAIL_SLUGS: readonly SystemTicketViewSlug[] = [
  "my-open",
  "my-pending",
  "following",
  "new-clients",
  "my-resolved",
];

const ADMIN_NOISE_RAIL_SLUGS: readonly SystemTicketViewSlug[] = ["noise-emails"];

export const SYSTEM_TICKET_VIEWS: readonly SystemTicketView[] = [
  {
    slug: "all-open",
    name: "All open",
    description: "Team-wide actionable queue.",
    adminOnly: true,
    railGroup: "TICKET",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "ALL",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "unassigned",
    name: "Unassigned",
    description: "Actionable queue waiting for an owner.",
    adminOnly: true,
    railGroup: "TICKET",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "UNASSIGNED",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "client-mail",
    name: "Client mail",
    description: "Live client-support work.",
    adminOnly: true,
    railGroup: "TICKET",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "ALL",
      work: "WORK_ONLY",
      workstream: CLIENT_SUPPORT_WORKSTREAM,
    }),
  },
  {
    slug: "portal-mail",
    name: "Portal mail",
    description: "Live portal / order-desk work.",
    adminOnly: true,
    railGroup: "TICKET",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "ALL",
      work: "WORK_ONLY",
      workstream: ORDER_DESK_WORKSTREAM,
    }),
  },
  {
    slug: "new-clients",
    name: "New Clients",
    description: "First ticket from a Client account created in the last 30 days.",
    adminOnly: false,
    railGroup: "TICKET",
    visibleTo: ["ADMIN", "CS_EXECUTIVE"],
    conditions: parseTicketViewConditions({
      firstTicketClientDays: 30,
      assignmentScope: "ALL",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "resolved",
    name: "Resolved",
    description: "Team-wide solved and closed work.",
    adminOnly: true,
    railGroup: "TICKET",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      statuses: ["RESOLVED", "CLOSED"],
      assignmentScope: "ALL",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "released",
    name: "Released",
    description: "Unassigned tickets an executive returned with a reason.",
    adminOnly: true,
    railGroup: "TICKET",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "UNASSIGNED",
      releasedUnassigned: true,
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "my-open",
    name: "My open",
    description: "Actionable work currently assigned to me.",
    adminOnly: false,
    railGroup: "TICKET",
    visibleTo: ["ADMIN", "CS_EXECUTIVE"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "ME",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "my-pending",
    name: "My pending customer",
    description: "My waiting-on-customer and on-hold tickets.",
    adminOnly: false,
    railGroup: "TICKET",
    visibleTo: ["ADMIN", "CS_EXECUTIVE"],
    conditions: parseTicketViewConditions({
      statuses: ["PENDING_CUSTOMER", "ON_HOLD"],
      assignmentScope: "ME",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "my-resolved",
    name: "My Resolved",
    description: "Solved and closed tickets assigned to me.",
    adminOnly: false,
    railGroup: "TICKET",
    visibleTo: ["ADMIN", "CS_EXECUTIVE"],
    conditions: parseTicketViewConditions({
      statuses: ["RESOLVED", "CLOSED"],
      assignmentScope: "ME",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "following",
    name: "Following",
    description: "Tickets I follow that are not assigned to me.",
    adminOnly: false,
    railGroup: "TICKET",
    visibleTo: ["CS_EXECUTIVE"],
    conditions: parseTicketViewConditions({
      statuses: ACTIONABLE_STATUSES,
      assignmentScope: "FOLLOWING",
      work: "WORK_ONLY",
    }),
  },
  {
    slug: "noise-emails",
    name: "Noise emails",
    description: "OOO, bounces, and other mail that is not work.",
    adminOnly: true,
    railGroup: "NOISE",
    visibleTo: ["ADMIN"],
    conditions: parseTicketViewConditions({
      assignmentScope: "ALL",
      work: "NOISE_ONLY",
    }),
  },
];

const SYSTEM_BY_SLUG = new Map<SystemTicketViewSlug, SystemTicketView>(
  SYSTEM_TICKET_VIEWS.map((view) => [view.slug, view]),
);

export function orderedSystemViewsForRole(
  role: AppRole,
  group: TicketViewRailGroup,
): readonly SystemTicketView[] {
  const slugs =
    group === "NOISE"
      ? role === "ADMIN"
        ? ADMIN_NOISE_RAIL_SLUGS
        : []
      : role === "ADMIN"
        ? ADMIN_TICKET_RAIL_SLUGS
        : EXECUTIVE_TICKET_RAIL_SLUGS;
  return slugs.map((slug) => {
    const view = SYSTEM_BY_SLUG.get(slug);
    if (!view) {
      throw new Error(`Missing system ticket view ${slug}.`);
    }
    return view;
  });
}

export function systemViewConditionsForRole(
  view: SystemTicketView,
  role: AppRole,
): TicketViewConditions {
  if (role === "CS_EXECUTIVE" && view.conditions.assignmentScope === "ALL") {
    return { ...view.conditions, assignmentScope: "ME" };
  }
  return view.conditions;
}

const RETIRED_TICKET_VIEW_SLUGS = ["new-tickets"] as const;

const RESERVED_SYSTEM_SLUGS = new Set<string>([
  ...SYSTEM_TICKET_VIEWS.map((view) => view.slug),
  ...RETIRED_TICKET_VIEW_SLUGS,
]);

export function isReservedTicketViewSlug(slug: string): boolean {
  return RESERVED_SYSTEM_SLUGS.has(slug.trim().toLowerCase());
}

export function slugFromViewName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

function dedupe<T>(value: readonly T[] | undefined): T[] | undefined {
  if (!value || value.length === 0) {
    return undefined;
  }
  return [...new Set(value)];
}

function intersectStatuses(
  source: readonly TicketStatus[] | undefined,
  live: readonly TicketStatus[],
): TicketStatus[] {
  if (!source || source.length === 0) {
    return [...live];
  }
  const allowed = new Set<TicketStatus>(live);
  return source.filter((status) => allowed.has(status));
}
