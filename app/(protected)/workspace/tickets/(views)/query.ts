import { TICKET_PRIORITIES, type TicketPriority } from "../../../../../lib/tickets/domain/priority";
import { TICKET_STATUSES, type TicketStatus } from "../../../../../lib/tickets/domain/status";
import {
  parseTicketViewSort,
  type TicketViewSort,
  type TicketViewWorkScope,
} from "../../../../../lib/tickets/domain/views";

export type TicketViewsUrlState = {
  v: string;
  page: number;
  sort?: TicketViewSort;
  q?: string;
  status?: TicketStatus;
  mailbox?: string;
  work?: TicketViewWorkScope;
  priority?: TicketPriority;
  tag?: string;
};

const KNOWN_KEYS = new Set([
  "v",
  "page",
  "sort",
  "q",
  "status",
  "mailbox",
  "work",
  "priority",
  "tag",
]);

export function parseTicketViewsSearchParams(
  searchParams: Record<string, string | string[] | undefined>,
  options: {
    defaultViewSlug: string;
    mailboxIds: ReadonlySet<string>;
    viewSlugs: ReadonlySet<string>;
  },
): { state: TicketViewsUrlState; changed: boolean } {
  const rawView = readString(searchParams.v)?.trim().toLowerCase();
  const v =
    rawView && options.viewSlugs.has(rawView) ? rawView : options.defaultViewSlug;

  const page = parsePage(readString(searchParams.page));
  const sort = safeSort(readString(searchParams.sort));
  const q = normalizeOptionalText(readString(searchParams.q));
  const status = parseOneOf(readString(searchParams.status), TICKET_STATUSES);
  const mailbox = parseMailbox(readString(searchParams.mailbox), options.mailboxIds);
  const work = parseWork(readString(searchParams.work));
  const priority = parseOneOf(readString(searchParams.priority), TICKET_PRIORITIES);
  const tag = normalizeTag(readString(searchParams.tag));

  const state: TicketViewsUrlState = {
    v,
    page,
    sort,
    q,
    status,
    mailbox,
    work,
    priority,
    tag,
  };

  return {
    state,
    changed: hasCanonicalDifference(searchParams, state, options.defaultViewSlug),
  };
}

export function buildTicketViewsHref(
  current: TicketViewsUrlState,
  patch: Partial<TicketViewsUrlState> = {},
): string {
  const next = applyPatch(current, patch);
  const params = new URLSearchParams();
  if (next.v) {
    params.set("v", next.v);
  }
  if (next.page > 1) {
    params.set("page", String(next.page));
  }
  if (next.sort) {
    params.set("sort", next.sort);
  }
  if (next.q) {
    params.set("q", next.q);
  }
  if (next.status) {
    params.set("status", next.status);
  }
  if (next.mailbox) {
    params.set("mailbox", next.mailbox);
  }
  if (next.work) {
    params.set("work", workToParam(next.work));
  }
  if (next.priority) {
    params.set("priority", next.priority);
  }
  if (next.tag) {
    params.set("tag", next.tag);
  }
  const encoded = params.toString();
  return encoded ? `/workspace/tickets?${encoded}` : "/workspace/tickets";
}

export function buildCanonicalTicketViewsHref(
  current: TicketViewsUrlState,
  defaultViewSlug: string,
  patch: Partial<TicketViewsUrlState> = {},
): string {
  const next = applyPatch(current, patch);
  return buildTicketViewsHref(
    next.v === defaultViewSlug ? { ...next, v: "" } : next,
  );
}

function applyPatch(
  current: TicketViewsUrlState,
  patch: Partial<TicketViewsUrlState>,
): TicketViewsUrlState {
  const next: TicketViewsUrlState = { ...current, ...patch };
  if (shouldResetPage(current, next, patch)) {
    next.page = 1;
  } else if (patch.page !== undefined) {
    next.page = Math.max(1, Math.trunc(patch.page));
  }
  return next;
}

export function clampPageToRealPage(input: {
  page: number;
  pageCount: number;
  total: number;
}): { page: number; changed: boolean } {
  if (input.total > 0 && input.pageCount > 0 && input.page > input.pageCount) {
    return { page: input.pageCount, changed: true };
  }
  return { page: input.page, changed: false };
}

export function normalizeWorkOverrideForBaseView(
  baseWork: TicketViewWorkScope,
  override: TicketViewWorkScope | undefined,
): TicketViewWorkScope | undefined {
  if (!override) {
    return undefined;
  }
  if (baseWork !== "BOTH") {
    return undefined;
  }
  return override === "BOTH" ? undefined : override;
}

export function workScopeChoicesForBaseView(baseWork: TicketViewWorkScope): Array<{
  value?: TicketViewWorkScope;
  label: string;
}> {
  if (baseWork === "WORK_ONLY") {
    return [{ label: "Work only (fixed by this view)" }];
  }
  if (baseWork === "NOISE_ONLY") {
    return [{ label: "Noise only (fixed by this view)" }];
  }
  return [
    { value: undefined, label: "View default (Work + noise)" },
    { value: "WORK_ONLY", label: "Work only" },
    { value: "NOISE_ONLY", label: "Noise only" },
  ];
}

function shouldResetPage(
  current: TicketViewsUrlState,
  next: TicketViewsUrlState,
  patch: Partial<TicketViewsUrlState>,
): boolean {
  if (patch.page !== undefined) {
    return false;
  }
  return (
    current.v !== next.v ||
    current.sort !== next.sort ||
    current.q !== next.q ||
    current.status !== next.status ||
    current.mailbox !== next.mailbox ||
    current.work !== next.work ||
    current.priority !== next.priority ||
    current.tag !== next.tag
  );
}

function parsePage(input: string | undefined): number {
  if (!input) {
    return 1;
  }
  const parsed = Number(input);
  if (!Number.isFinite(parsed)) {
    return 1;
  }
  return Math.max(1, Math.trunc(parsed));
}

function parseMailbox(
  input: string | undefined,
  mailboxIds: ReadonlySet<string>,
): string | undefined {
  if (!input) {
    return undefined;
  }
  return mailboxIds.has(input) ? input : undefined;
}

function parseWork(input: string | undefined): TicketViewWorkScope | undefined {
  if (!input) {
    return undefined;
  }
  switch (input) {
    case "work":
      return "WORK_ONLY";
    case "noise":
      return "NOISE_ONLY";
    case "both":
      return "BOTH";
    default:
      return undefined;
  }
}

export function workToParam(work: TicketViewWorkScope): string {
  switch (work) {
    case "WORK_ONLY":
      return "work";
    case "NOISE_ONLY":
      return "noise";
    case "BOTH":
      return "both";
  }
}

function safeSort(input: string | undefined): TicketViewSort | undefined {
  if (!input) {
    return undefined;
  }
  try {
    return parseTicketViewSort(input);
  } catch {
    return undefined;
  }
}

function parseOneOf<const T extends readonly string[]>(
  input: string | undefined,
  values: T,
): T[number] | undefined {
  if (!input) {
    return undefined;
  }
  return values.includes(input as T[number]) ? (input as T[number]) : undefined;
}

function normalizeTag(input: string | undefined): string | undefined {
  if (!input) {
    return undefined;
  }
  const normalized = input.trim().toLowerCase();
  return normalized === "" ? undefined : normalized;
}

function normalizeOptionalText(input: string | undefined): string | undefined {
  const normalized = input?.trim();
  return normalized ? normalized : undefined;
}

function hasCanonicalDifference(
  source: Record<string, string | string[] | undefined>,
  state: TicketViewsUrlState,
  defaultViewSlug: string,
): boolean {
  const sourceParams = new URLSearchParams();
  for (const [key, value] of Object.entries(source)) {
    if (!KNOWN_KEYS.has(key)) {
      if (readString(value)?.length) {
        return true;
      }
      continue;
    }
    const first = readString(value);
    if (first !== undefined) {
      sourceParams.set(key, first);
    }
  }
  const canonicalHref = buildCanonicalTicketViewsHref(state, defaultViewSlug);
  const canonicalQuery = canonicalHref.split("?")[1] ?? "";
  return sourceParams.toString() !== canonicalQuery;
}

function readString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
