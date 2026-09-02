import { isClientOfficeClosing } from "../../clients/domain/time-zones";
import type { TicketCategory } from "./category";
import type { TicketStatus } from "./status";

export { isClientOfficeClosing };

export const PLAY_LIST_CAP = 12;

/** Shift Play live work: New and Open only. Waiting (Pending / On hold) is a separate list. */
export const LIVE_DESK_STATUSES: readonly TicketStatus[] = ["NEW", "OPEN"];

/** Admin floor flags an executive at this many live assigned tickets. */
export const OVERLOADED_LIVE_COUNT = 8;

export type PlayBoostSignal =
  | "UNREAD_INBOUND"
  | "MISSING_DUE"
  | "TIMEZONE_CLOSING"
  | "HOUSE";

const SIGNAL_RANK: PlayBoostSignal[] = [
  "UNREAD_INBOUND",
  "MISSING_DUE",
  "TIMEZONE_CLOSING",
  "HOUSE",
];

const WHY: Record<PlayBoostSignal, string> = {
  UNREAD_INBOUND: "Unread inbound",
  MISSING_DUE: "Missing client due",
  TIMEZONE_CLOSING: "Client office closing",
  HOUSE: "House account",
};

export type PlayRankInput = {
  id: string;
  createdAt: Date;
  firstResponseDueAt: Date;
  resolutionDueAt: Date;
  firstRespondedAt: Date | null;
  clientDueAt: Date | null;
  unreadInbound: boolean;
  category: TicketCategory;
  houseAccount: boolean;
  ianaTimeZone: string | null;
};

export function isLiveDeskStatus(status: TicketStatus): boolean {
  return LIVE_DESK_STATUSES.includes(status);
}

export function clockRemainingMs(input: PlayRankInput, now: Date): number {
  const slaDue = input.firstRespondedAt
    ? input.resolutionDueAt
    : input.firstResponseDueAt;
  const deadlines = [slaDue.getTime()];
  if (input.clientDueAt) {
    deadlines.push(input.clientDueAt.getTime());
  }
  return Math.min(...deadlines) - now.getTime();
}

export function rankPlayList(
  inputs: PlayRankInput[],
  now: Date,
): PlayRankInput[] {
  return [...inputs].sort((left, right) => {
    const delta = clockRemainingMs(left, now) - clockRemainingMs(right, now);
    if (delta !== 0) {
      return delta;
    }
    const created = left.createdAt.getTime() - right.createdAt.getTime();
    if (created !== 0) {
      return created;
    }
    return left.id.localeCompare(right.id);
  });
}

function winningSignal(
  input: PlayRankInput,
  now: Date,
): PlayBoostSignal | null {
  if (input.unreadInbound) {
    return "UNREAD_INBOUND";
  }
  if (
    (input.category === "NEW_ORDER" || input.category === "REVISION") &&
    !input.clientDueAt
  ) {
    return "MISSING_DUE";
  }
  if (input.ianaTimeZone && isClientOfficeClosing(now, input.ianaTimeZone)) {
    return "TIMEZONE_CLOSING";
  }
  if (input.houseAccount) {
    return "HOUSE";
  }
  return null;
}

export function boostWhy(input: PlayRankInput, now: Date): string | null {
  const signal = winningSignal(input, now);
  return signal ? WHY[signal] : null;
}

export function applyPlayBoosts(
  ranked: PlayRankInput[],
  now: Date,
): PlayRankInput[] {
  const breached: PlayRankInput[] = [];
  const rest: PlayRankInput[] = [];
  for (const row of ranked) {
    if (clockRemainingMs(row, now) < 0) {
      breached.push(row);
    } else {
      rest.push(row);
    }
  }
  const boostable = rest
    .filter((row) => winningSignal(row, now))
    .sort((left, right) => {
      const leftRank = SIGNAL_RANK.indexOf(winningSignal(left, now)!);
      const rightRank = SIGNAL_RANK.indexOf(winningSignal(right, now)!);
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return clockRemainingMs(left, now) - clockRemainingMs(right, now);
    })
    .slice(0, 3);
  const boostIds = new Set(boostable.map((row) => row.id));
  const unboosted = rest.filter((row) => !boostIds.has(row.id));
  return [...breached, ...boostable, ...unboosted];
}

export function capPlayList<T>(rows: T[]): { items: T[]; remainder: number } {
  if (rows.length <= PLAY_LIST_CAP) {
    return { items: rows, remainder: 0 };
  }
  return {
    items: rows.slice(0, PLAY_LIST_CAP),
    remainder: rows.length - PLAY_LIST_CAP,
  };
}
