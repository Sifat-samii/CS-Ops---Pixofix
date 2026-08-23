export type SlaDisplayState =
  | "healthy"
  | "warning"
  | "critical"
  | "breached";

export function slaDisplayState(input: {
  dueAt: Date;
  now: Date;
  startedAt: Date;
  breached: boolean;
}): SlaDisplayState {
  const { dueAt, now, startedAt, breached } = input;

  if (breached || now.getTime() >= dueAt.getTime()) {
    return "breached";
  }

  const totalMs = dueAt.getTime() - startedAt.getTime();
  if (totalMs <= 0) {
    return "critical";
  }

  const remainingMs = dueAt.getTime() - now.getTime();
  const remaining = remainingMs / totalMs;

  if (remaining > 0.5) {
    return "healthy";
  }
  if (remaining >= 0.25) {
    return "warning";
  }
  return "critical";
}
