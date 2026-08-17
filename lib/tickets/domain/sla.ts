import { isSlaPaused, type TicketStatus } from "./status";
import { DEFAULT_SLA_POLICIES, type TicketPriority } from "./priority";

export type SlaClock = {
  firstResponseDueAt: Date;
  resolutionDueAt: Date;
  firstRespondedAt: Date | null;
  resolvedAt: Date | null;
  pausedAt: Date | null;
  pausedMs: number;
};

export type SlaSnapshot = SlaClock & {
  firstResponseBreached: boolean;
  resolutionBreached: boolean;
};

export function createSlaClock(
  priority: TicketPriority,
  startedAt: Date,
  policies = DEFAULT_SLA_POLICIES,
): SlaClock {
  const policy = policies[priority];
  return {
    firstResponseDueAt: addMinutes(startedAt, policy.firstResponseMinutes),
    resolutionDueAt: addMinutes(startedAt, policy.resolutionMinutes),
    firstRespondedAt: null,
    resolvedAt: null,
    pausedAt: null,
    pausedMs: 0,
  };
}

export function applySlaStatusChange(
  clock: SlaClock,
  from: TicketStatus,
  to: TicketStatus,
  at: Date,
): SlaClock {
  let next = { ...clock };

  if (!isSlaPaused(from) && isSlaPaused(to)) {
    next = { ...next, pausedAt: at };
  }

  if (isSlaPaused(from) && !isSlaPaused(to) && next.pausedAt) {
    const pausedMs = at.getTime() - next.pausedAt.getTime();
    next = {
      ...next,
      firstResponseDueAt: new Date(next.firstResponseDueAt.getTime() + pausedMs),
      resolutionDueAt: new Date(next.resolutionDueAt.getTime() + pausedMs),
      pausedMs: next.pausedMs + pausedMs,
      pausedAt: null,
    };
  }

  if ((to === "RESOLVED" || to === "CLOSED") && !next.resolvedAt) {
    next = { ...next, resolvedAt: at };
  }

  if (to === "OPEN" && (from === "RESOLVED" || from === "CLOSED")) {
    next = { ...next, resolvedAt: null };
  }

  return next;
}

export function recordFirstResponse(clock: SlaClock, at: Date): SlaClock {
  if (clock.firstRespondedAt) {
    return clock;
  }
  return { ...clock, firstRespondedAt: at };
}

export function evaluateSla(clock: SlaClock, now: Date): SlaSnapshot {
  const comparisonTime = (clock.pausedAt ?? now).getTime();
  const firstResponseDeadline = clock.firstResponseDueAt.getTime();
  const resolutionDeadline = clock.resolutionDueAt.getTime();
  const firstResponseAt = clock.firstRespondedAt?.getTime();
  const resolvedAt = clock.resolvedAt?.getTime();

  return {
    ...clock,
    firstResponseBreached: firstResponseAt
      ? firstResponseAt >= firstResponseDeadline
      : comparisonTime >= firstResponseDeadline,
    resolutionBreached: resolvedAt
      ? resolvedAt >= resolutionDeadline
      : comparisonTime >= resolutionDeadline,
  };
}

function addMinutes(start: Date, minutes: number): Date {
  return new Date(start.getTime() + minutes * 60_000);
}
