import type {
  NotificationType,
  Prisma,
  PrismaClient,
} from "../../../generated/prisma/client";
import { getClockMenuState } from "../../attendance/server/attendance-service";
import { ianaTimeZone } from "../../clients/domain/normalize";
import { clientOfficeStatus } from "../../clients/domain/time-zones";
import { calendarDateInTimeZone, dateKey } from "../../hr/calendar";
import {
  PRESENCE_LABELS,
  type PresenceIndicator,
} from "../../presence/domain/indicator";
import { listPresenceStatuses } from "../../presence/server/presence-service";
import type { TicketCategory } from "../domain/category";
import {
  applyPlayBoosts,
  boostWhy,
  capPlayList,
  clockRemainingMs,
  LIVE_DESK_STATUSES,
  OVERLOADED_LIVE_COUNT,
  rankPlayList,
  type PlayRankInput,
} from "../domain/desk-play";
import {
  ticketNextBestAction,
  type NextBestAction,
} from "../domain/next-best-action";
import { hasUnreadInbound } from "../domain/read-cursor";
import { evaluateSla } from "../domain/sla";
import type { TicketStatus } from "../domain/status";
import { CLIENT_SUPPORT_WORKSTREAM, ORDER_DESK_WORKSTREAM } from "../domain/workstream";
import { listReadCursorsForTickets } from "./read-cursor";
import {
  buildTicketListWhere,
  type TicketActor,
  type TicketListFilter,
} from "./ticket-service";

type Db = PrismaClient | Prisma.TransactionClient;

/** Zendesk-style triage buckets. Solved counts work that no longer needs a reply. */
const OPEN_STATUSES: TicketStatus[] = ["NEW", "OPEN"];
const PENDING_STATUSES: TicketStatus[] = ["PENDING_CUSTOMER", "ON_HOLD"];
const SOLVED_STATUSES: TicketStatus[] = ["RESOLVED", "CLOSED"];
const LIVE_STATUSES: TicketStatus[] = [...OPEN_STATUSES, ...PENDING_STATUSES];

const DUE_SOON_WINDOW_MS = 2 * 60 * 60 * 1000;
const UPDATES_LIMIT = 8;

export type DeskCounters = {
  open: number;
  pending: number;
  solved: number;
};

export type DeskSummary = {
  unassigned: number;
  needsFirstResponse: number;
  slaBreached: number;
  dueSoon: number;
};

export type DeskUpdate = {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  createdAt: Date;
  readAt: Date | null;
  ticketId: string | null;
  ticketNumber: string | null;
};

export type DeskDashboard = {
  counters: DeskCounters;
  summary: DeskSummary;
  updates: DeskUpdate[];
};

export type DeskFloorPresence = PresenceIndicator | "OFFLINE";

export type DeskPresenceTally = {
  label: string;
  state: PresenceIndicator;
  count: number;
};

export type DeskFloorPresenceTally = {
  label: string;
  state: DeskFloorPresence;
  count: number;
};

export type DeskOps = {
  clockAction: "hidden" | "present" | "signOff" | "signedOff" | "unavailable" | "shiftEnd";
  clockShiftName: string | null;
  clockMessage: string | null;
  blocksSignOff: boolean;
  openAssignedCount: number;
  incomingHandovers: number;
  presence: DeskPresenceTally[];
  queueSize: number;
  handoverBatchesToday: number;
};

export type DeskPlayRow = {
  id: string;
  number: string;
  subject: string;
  customerEmail: string;
  clientInternalName: string | null;
  category: TicketCategory;
  status: TicketStatus;
  assigneeId: string | null;
  clockRemainingMs: number;
  officeStatus: "open" | "sleeping" | null;
  nba: NextBestAction;
  boostWhy: string | null;
  hasFiles: boolean;
  mailboxAddress: string;
};

export type DeskPlayFloorFlag = {
  kind: "overloaded" | "idle-with-queue" | "missing-coverage";
  label: string;
};

export type DeskPlayFloorPerson = {
  userId: string;
  name: string;
  liveCount: number;
  presence: DeskFloorPresence;
};

export type DeskPlayRecentRelease = {
  id: string;
  ticketId: string;
  ticketNumber: string;
  subject: string;
  reason: string;
  releasedByName: string;
  createdAt: Date;
  cause: "EXECUTIVE" | "AUTO_SIGN_OFF";
};

export type DeskPlayFloor = {
  presence: DeskFloorPresenceTally[];
  queueSize: number;
  hotQueueCount: number;
  handoverBatchesToday: number;
  flags: DeskPlayFloorFlag[];
  people: DeskPlayFloorPerson[];
  recentReleases: DeskPlayRecentRelease[];
};

export type DeskPlay = {
  ops: DeskOps;
  liveItems: DeskPlayRow[];
  liveTotal: number;
  liveRemainder: number;
  waitingOnCustomer: number;
  claimItems: DeskPlayRow[];
  claimTotal: number;
  claimClientTotal: number;
  claimPortalTotal: number;
  claimRemainder: number;
  floor: DeskPlayFloor | null;
  refreshedAt: Date;
};

const PLAY_FETCH_CAP = 100;
const COVERING_PRESENCE = new Set<DeskFloorPresence>([
  "ONLINE",
  "BUSY",
  "ON_BREAK",
]);
const FLOOR_PRESENCE_ORDER: DeskFloorPresence[] = [
  "ONLINE",
  "BUSY",
  "ON_BREAK",
  "IDLE",
  "ABSENT",
  "OFFLINE",
];
export const FLOOR_PRESENCE_LABELS: Record<DeskFloorPresence, string> = {
  ...PRESENCE_LABELS,
  OFFLINE: "Offline",
};

const playTicketSelect = {
  id: true,
  number: true,
  subject: true,
  customerEmail: true,
  category: true,
  status: true,
  createdAt: true,
  firstResponseDueAt: true,
  resolutionDueAt: true,
  firstRespondedAt: true,
  clientDueAt: true,
  assignment: { select: { assigneeId: true } },
  mailbox: { select: { address: true } },
  client: {
    select: {
      internalName: true,
      houseAccount: true,
      timeZone: true,
      country: true,
    },
  },
  _count: { select: { attachments: true, fileLinks: true } },
  messages: {
    where: { direction: "INBOUND" as const },
    orderBy: { sentAt: "desc" as const },
    take: 1,
    select: { sentAt: true },
  },
} satisfies Prisma.TicketSelect;

type PlayTicket = Prisma.TicketGetPayload<{ select: typeof playTicketSelect }>;

/**
 * Counters, summary chips and the updates feed in one parallel pool round.
 * Do not wrap these reads in `$transaction([...])`: Prisma 7 pins that batch to
 * one `pg` client, then runs nested selects concurrently, which `pg@8.20+`
 * deprecates and `pg@9` will reject.
 * The scope filter (mailbox facet, ownership view, work vs noise, workstream) is
 * shared with the ticket list so every number on the page agrees with the table.
 */
export async function loadDeskDashboard(
  prisma: PrismaClient,
  actor: TicketActor,
  filter: TicketListFilter,
  options: { now?: Date } = {},
): Promise<DeskDashboard> {
  const now = options.now ?? new Date();
  const dueCutoff = new Date(now.getTime() + DUE_SOON_WINDOW_MS);
  const scope = scopeWhere(actor, filter);
  const queueScope = buildTicketListWhere(actor, {
    ...filter,
    status: undefined,
    search: undefined,
    cursor: undefined,
    view: "unassigned",
  });

  const [
    open,
    pending,
    solved,
    unassigned,
    needsFirstResponse,
    dueSoon,
    breachCandidates,
    notifications,
  ] = await Promise.all([
    prisma.ticket.count({ where: { ...scope, status: { in: OPEN_STATUSES } } }),
    prisma.ticket.count({
      where: { ...scope, status: { in: PENDING_STATUSES } },
    }),
    prisma.ticket.count({
      where: { ...scope, status: { in: SOLVED_STATUSES } },
    }),
    prisma.ticket.count({
      where: { ...queueScope, status: { in: LIVE_STATUSES } },
    }),
    prisma.ticket.count({
      where: {
        ...scope,
        status: { in: LIVE_STATUSES },
        firstRespondedAt: null,
      },
    }),
    prisma.ticket.count({
      where: {
        ...scope,
        status: { in: LIVE_STATUSES },
        clientDueAt: { lte: dueCutoff },
      },
    }),
    prisma.ticket.findMany({
      where: {
        ...scope,
        status: { not: "CLOSED" },
        // A breach always implies a deadline already in the past, so this is a
        // safe superset of the rows the SLA clock can flag.
        OR: [
          { firstResponseDueAt: { lte: now } },
          { resolutionDueAt: { lte: now } },
        ],
      },
      select: {
        firstResponseDueAt: true,
        resolutionDueAt: true,
        firstRespondedAt: true,
        resolvedAt: true,
        slaPausedAt: true,
        slaPausedMs: true,
      },
    }),
    prisma.notification.findMany({
      where: { userId: actor.id },
      orderBy: { createdAt: "desc" },
      take: UPDATES_LIMIT,
      select: {
        id: true,
        title: true,
        body: true,
        type: true,
        createdAt: true,
        readAt: true,
        ticketId: true,
        ticket: { select: { number: true } },
      },
    }),
  ]);

  const slaBreached = breachCandidates.filter((ticket) => {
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

  return {
    counters: { open, pending, solved },
    summary: { unassigned, needsFirstResponse, slaBreached, dueSoon },
    updates: notifications.map((notification) => ({
      id: notification.id,
      title: notification.title,
      body: notification.body,
      type: notification.type,
      createdAt: notification.createdAt,
      readAt: notification.readAt,
      ticketId: notification.ticketId,
      ticketNumber: notification.ticket?.number ?? null,
    })),
  };
}

/**
 * Shift Play payload: ranked live My Tickets, Claim queue, and Admin floor.
 * Ranking stays in memory after a capped fetch; totals use count().
 */
export async function loadDeskPlay(
  prisma: PrismaClient,
  actor: TicketActor,
  options: { now?: Date } = {},
): Promise<DeskPlay> {
  const now = options.now ?? new Date();
  const playFilter: TicketListFilter = {
    actionable: true,
  };
  const liveWhere = buildTicketListWhere(actor, {
    ...playFilter,
    view: "mine",
    statuses: [...LIVE_DESK_STATUSES],
  });
  const waitingWhere = buildTicketListWhere(actor, {
    ...playFilter,
    view: "mine",
    statuses: PENDING_STATUSES,
  });
  const claimWhere = buildTicketListWhere(actor, {
    ...playFilter,
    view: "unassigned",
    statuses: [...LIVE_DESK_STATUSES],
  });
  const claimClientWhere = buildTicketListWhere(actor, {
    ...playFilter,
    view: "unassigned",
    statuses: [...LIVE_DESK_STATUSES],
    workstream: CLIENT_SUPPORT_WORKSTREAM,
  });
  const claimPortalWhere = buildTicketListWhere(actor, {
    ...playFilter,
    view: "unassigned",
    statuses: [...LIVE_DESK_STATUSES],
    workstream: ORDER_DESK_WORKSTREAM,
  });
  const hotCutoff = new Date(now.getTime() + DUE_SOON_WINDOW_MS);

  const [
    liveCandidates,
    liveTotal,
    waitingOnCustomer,
    claimClientCandidates,
    claimPortalCandidates,
    claimClientTotal,
    claimPortalTotal,
    hotQueueCount,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: liveWhere,
      select: playTicketSelect,
      take: PLAY_FETCH_CAP,
    }),
    prisma.ticket.count({ where: liveWhere }),
    prisma.ticket.count({ where: waitingWhere }),
    prisma.ticket.findMany({
      where: claimClientWhere,
      select: playTicketSelect,
      take: PLAY_FETCH_CAP,
    }),
    prisma.ticket.findMany({
      where: claimPortalWhere,
      select: playTicketSelect,
      take: PLAY_FETCH_CAP,
    }),
    prisma.ticket.count({ where: claimClientWhere }),
    prisma.ticket.count({ where: claimPortalWhere }),
    prisma.ticket.count({
      where: {
        ...claimWhere,
        OR: [
          { clientDueAt: { lte: hotCutoff } },
          {
            AND: [
              { firstRespondedAt: null },
              { firstResponseDueAt: { lte: hotCutoff } },
            ],
          },
          {
            AND: [
              { firstRespondedAt: { not: null } },
              { resolutionDueAt: { lte: hotCutoff } },
            ],
          },
        ],
      },
    }),
  ]);

  const ops = await loadDeskOps(prisma, actor, playFilter, { now });
  const claimCandidates = [...claimClientCandidates, ...claimPortalCandidates];
  const [liveRanked, claimRanked] = await Promise.all([
    rankPlayTickets(prisma, actor, liveCandidates, now),
    rankPlayTickets(prisma, actor, claimCandidates, now, { cap: false }),
  ]);
  const floor =
    actor.role === "ADMIN"
      ? await loadDeskPlayFloor(prisma, ops, hotQueueCount, now)
      : null;
  const claimTotal = claimClientTotal + claimPortalTotal;

  return {
    ops,
    liveItems: liveRanked.items,
    liveTotal,
    liveRemainder: Math.max(0, liveTotal - liveRanked.items.length),
    waitingOnCustomer,
    claimItems: claimRanked.items,
    claimTotal,
    claimClientTotal,
    claimPortalTotal,
    claimRemainder: Math.max(0, claimTotal - claimRanked.items.length),
    floor,
    refreshedAt: now,
  };
}

/**
 * Shift-context strip. Executives see their own clock and incoming handovers;
 * Admins see who is actually covering the desk and how deep the queue is.
 */
export async function loadDeskOps(
  prisma: Db,
  actor: TicketActor,
  filter: TicketListFilter,
  options: { now?: Date } = {},
): Promise<DeskOps> {
  const now = options.now ?? new Date();

  if (actor.role === "CS_EXECUTIVE") {
    const [clock, incomingHandovers] = await Promise.all([
      getClockMenuState(prisma, { userId: actor.id, now }),
      prisma.ticketHandover.count({
        where: { toUserId: actor.id, status: "PENDING" },
      }),
    ]);
    return {
      clockAction: clock.action,
      clockShiftName: clock.shiftName,
      clockMessage: clock.message,
      blocksSignOff: clock.blocksSignOff,
      openAssignedCount: clock.assignedTicketCount,
      incomingHandovers,
      presence: [],
      queueSize: 0,
      handoverBatchesToday: 0,
    };
  }

  const queueScope = buildTicketListWhere(actor, {
    ...filter,
    status: undefined,
    search: undefined,
    cursor: undefined,
    view: "unassigned",
  });
  const [statuses, queueSize, handoverBatchesToday] = await Promise.all([
    listPresenceStatuses(prisma, now),
    prisma.ticket.count({
      where: { ...queueScope, status: { in: LIVE_STATUSES } },
    }),
    prisma.ticketHandover.count({
      where: { workDate: calendarDateInTimeZone(now) },
    }),
  ]);

  return {
    clockAction: "hidden",
    clockShiftName: null,
    clockMessage: null,
    blocksSignOff: false,
    openAssignedCount: 0,
    incomingHandovers: 0,
    presence: tallyPresence(statuses),
    queueSize,
    handoverBatchesToday,
  };
}

function tallyPresence(
  statuses: Record<string, PresenceIndicator>,
): DeskPresenceTally[] {
  const order: PresenceIndicator[] = [
    "ONLINE",
    "BUSY",
    "ON_BREAK",
    "IDLE",
    "ABSENT",
  ];
  const counts = new Map<PresenceIndicator, number>();
  for (const state of Object.values(statuses)) {
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  return order
    .filter((state) => (counts.get(state) ?? 0) > 0)
    .map((state) => ({
      state,
      label: PRESENCE_LABELS[state],
      count: counts.get(state) ?? 0,
    }));
}

function tallyFloorPresence(people: DeskPlayFloorPerson[]): DeskFloorPresenceTally[] {
  const counts = new Map<DeskFloorPresence, number>();
  for (const person of people) {
    counts.set(person.presence, (counts.get(person.presence) ?? 0) + 1);
  }
  return FLOOR_PRESENCE_ORDER.filter((state) => (counts.get(state) ?? 0) > 0).map(
    (state) => ({
      state,
      label: FLOOR_PRESENCE_LABELS[state],
      count: counts.get(state) ?? 0,
    }),
  );
}

function sortFloorPeople(people: DeskPlayFloorPerson[]): DeskPlayFloorPerson[] {
  const rank = new Map(FLOOR_PRESENCE_ORDER.map((state, index) => [state, index]));
  return [...people].sort((left, right) => {
    const presenceDelta =
      (rank.get(left.presence) ?? 99) - (rank.get(right.presence) ?? 99);
    if (presenceDelta !== 0) {
      return presenceDelta;
    }
    return left.name.localeCompare(right.name);
  });
}

function scopeWhere(
  actor: TicketActor,
  filter: TicketListFilter,
): Prisma.TicketWhereInput {
  return buildTicketListWhere(actor, {
    ...filter,
    status: undefined,
    search: undefined,
    cursor: undefined,
  });
}

async function rankPlayTickets(
  prisma: PrismaClient,
  actor: TicketActor,
  rows: PlayTicket[],
  now: Date,
  options: { cap?: boolean } = {},
): Promise<{ items: DeskPlayRow[] }> {
  const cursors = await listReadCursorsForTickets(prisma, {
    userId: actor.id,
    ticketIds: rows.map((row) => row.id),
  });
  const ranked = applyPlayBoosts(
    rankPlayList(
      rows.map((row) => toPlayRankInput(row, unreadInboundOf(row, cursors))),
      now,
    ),
    now,
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  const items = options.cap === false ? ranked : capPlayList(ranked).items;
  return {
    items: items.flatMap((input) => {
      const row = byId.get(input.id);
      return row ? [toDeskPlayRow(row, input, now)] : [];
    }),
  };
}

function unreadInboundOf(
  row: PlayTicket,
  cursors: Map<string, Date>,
): boolean {
  return hasUnreadInbound({
    latestInboundAt: row.messages[0]?.sentAt ?? null,
    lastReadAt: cursors.get(row.id) ?? null,
  });
}

function toPlayRankInput(row: PlayTicket, unreadInbound: boolean): PlayRankInput {
  return {
    id: row.id,
    createdAt: row.createdAt,
    firstResponseDueAt: row.firstResponseDueAt,
    resolutionDueAt: row.resolutionDueAt,
    firstRespondedAt: row.firstRespondedAt,
    clientDueAt: row.clientDueAt,
    unreadInbound,
    category: row.category,
    houseAccount: row.client?.houseAccount ?? false,
    ianaTimeZone: ianaTimeZone(row.client?.timeZone, row.client?.country),
  };
}

function toDeskPlayRow(
  row: PlayTicket,
  input: PlayRankInput,
  now: Date,
): DeskPlayRow {
  const iana = input.ianaTimeZone;
  const office = iana ? clientOfficeStatus(now, iana) : null;
  const hasFiles = row._count.attachments > 0 || row._count.fileLinks > 0;
  return {
    id: row.id,
    number: row.number,
    subject: row.subject,
    customerEmail: row.customerEmail,
    clientInternalName: row.client?.internalName ?? null,
    category: row.category,
    status: row.status,
    assigneeId: row.assignment?.assigneeId ?? null,
    clockRemainingMs: clockRemainingMs(input, now),
    officeStatus: office === "open" || office === "sleeping" ? office : null,
    nba: ticketNextBestAction({ ...input, status: row.status, hasFiles }, now),
    boostWhy: boostWhy(input, now),
    hasFiles,
    mailboxAddress: row.mailbox.address,
  };
}

async function loadDeskPlayFloor(
  prisma: PrismaClient,
  ops: DeskOps,
  hotQueueCount: number,
  now: Date,
): Promise<DeskPlayFloor> {
  const [statuses, members] = await Promise.all([
    listPresenceStatuses(prisma, now),
    prisma.user.findMany({
      where: {
        accountStatus: "ACTIVE",
        role: "CS_EXECUTIVE",
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const memberIds = members.map((user) => user.id);
  const liveCounts =
    memberIds.length === 0
      ? []
      : await prisma.ticketAssignment.groupBy({
          by: ["assigneeId"],
          where: {
            assigneeId: { in: memberIds },
            ticket: {
              actionable: true,
              status: { in: OPEN_STATUSES },
            },
          },
          _count: { _all: true },
        });
  const liveByAssignee = new Map(
    liveCounts.map((row) => [row.assigneeId, row._count._all]),
  );
  const people = sortFloorPeople(
    members.map((user) => ({
      userId: user.id,
      name: user.name,
      liveCount: liveByAssignee.get(user.id) ?? 0,
      presence: statuses[user.id] ?? "OFFLINE",
    })),
  );
  const covering = people.filter((person) => COVERING_PRESENCE.has(person.presence));
  const flags: DeskPlayFloorFlag[] = [];
  if (people.some((person) => person.liveCount >= OVERLOADED_LIVE_COUNT)) {
    flags.push({ kind: "overloaded", label: "Overloaded" });
  }
  if (ops.queueSize > 0 && covering.some((person) => person.liveCount === 0)) {
    flags.push({ kind: "idle-with-queue", label: "Idle with queue" });
  }
  if (covering.length === 0) {
    flags.push({ kind: "missing-coverage", label: "Missing coverage" });
  }
  const recentReleaseRows = await prisma.ticketRelease.findMany({
    where: { createdAt: { gte: officeDayStart(now) } },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: {
      id: true,
      ticketId: true,
      reason: true,
      cause: true,
      createdAt: true,
      releasedBy: { select: { name: true } },
      ticket: { select: { number: true, subject: true } },
    },
  });
  return {
    presence: tallyFloorPresence(people),
    queueSize: ops.queueSize,
    hotQueueCount,
    handoverBatchesToday: ops.handoverBatchesToday,
    flags,
    people,
    recentReleases: recentReleaseRows.map((row) => ({
      id: row.id,
      ticketId: row.ticketId,
      ticketNumber: row.ticket.number,
      subject: row.ticket.subject,
      reason: row.reason,
      releasedByName: row.releasedBy.name,
      createdAt: row.createdAt,
      cause: row.cause,
    })),
  };
}

/** Asia/Dhaka has no DST. Instant for 00:00 on the office calendar date. */
function officeDayStart(now: Date): Date {
  return new Date(`${dateKey(calendarDateInTimeZone(now))}T00:00:00+06:00`);
}
