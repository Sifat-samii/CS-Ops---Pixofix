export const AUTO_SIGN_OFF_GRACE_MS = 30 * 60 * 1000;

export const AUTO_SIGN_OFF_RELEASE_REASON =
  "Automatically signed off after shift.";

export type OvertimeRunSnapshot = {
  source: "ASSIGNED" | "AUTO";
  startedAt: Date | null;
  endedAt: Date | null;
  extraMinutes: number;
};

export function assignedOvertimeEndsAt(
  startedAt: Date,
  extraMinutes: number,
): Date {
  return new Date(startedAt.getTime() + extraMinutes * 60_000);
}

export function isOvertimeRunActive(
  run: OvertimeRunSnapshot | null,
  now: Date,
): boolean {
  if (!run?.startedAt || run.endedAt) {
    return false;
  }
  if (run.source === "ASSIGNED") {
    return now.getTime() < assignedOvertimeEndsAt(run.startedAt, run.extraMinutes).getTime();
  }
  return true;
}

export function autoSignOffDueAt(input: {
  shiftEnd: Date;
  overtime: OvertimeRunSnapshot | null;
}): Date | null {
  const run = input.overtime;
  if (!run?.startedAt) {
    return new Date(input.shiftEnd.getTime() + AUTO_SIGN_OFF_GRACE_MS);
  }
  if (run.source === "AUTO" && !run.endedAt) {
    return null;
  }
  const runStopsAt =
    run.endedAt ??
    (run.source === "ASSIGNED"
      ? assignedOvertimeEndsAt(run.startedAt, run.extraMinutes)
      : null);
  if (!runStopsAt) {
    return null;
  }
  return new Date(
    Math.max(runStopsAt.getTime(), input.shiftEnd.getTime()) +
      AUTO_SIGN_OFF_GRACE_MS,
  );
}

export function isAutoSignOffDue(input: {
  shiftEnd: Date;
  overtime: OvertimeRunSnapshot | null;
  now: Date;
}): boolean {
  if (isOvertimeRunActive(input.overtime, input.now)) {
    return false;
  }
  const dueAt = autoSignOffDueAt({
    shiftEnd: input.shiftEnd,
    overtime: input.overtime,
  });
  return dueAt !== null && input.now.getTime() >= dueAt.getTime();
}
