import type { AvailabilityStatus } from "./status";

export type AvailabilitySpan = {
  status: AvailabilityStatus;
  startedAt: Date;
  endedAt: Date | null;
};

export function sumStatusMinutes(
  spans: AvailabilitySpan[],
  status: AvailabilityStatus,
  windowStart: Date,
  windowEnd: Date,
): number {
  return spans
    .filter((span) => span.status === status)
    .reduce((total, span) => {
      const start = Math.max(span.startedAt.getTime(), windowStart.getTime());
      const end = Math.min(
        (span.endedAt ?? windowEnd).getTime(),
        windowEnd.getTime(),
      );
      if (end <= start) {
        return total;
      }
      return total + Math.round((end - start) / 60_000);
    }, 0);
}

export function netWorkingMinutes(
  elapsedMinutes: number,
  breakMinutes: number,
): number {
  return Math.max(0, elapsedMinutes - breakMinutes);
}
