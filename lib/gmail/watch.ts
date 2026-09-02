const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function watchExpiryAgeHours(
  expiry: Date | null,
  now: Date,
): number | null {
  if (!expiry) {
    return null;
  }
  return (expiry.getTime() - now.getTime()) / HOUR_MS;
}

export function isInvalidHistoryError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const withCode = error as {
    code?: unknown;
    message?: unknown;
    response?: { status?: unknown };
  };
  const status = Number(withCode.code ?? withCode.response?.status);
  if (status === 404) {
    return true;
  }
  if (status !== 400) {
    return false;
  }
  const message = typeof withCode.message === "string" ? withCode.message : "";
  return /history/i.test(message);
}

export function watchRenewalDue(
  expiry: Date | null,
  now: Date,
  leadMs = DAY_MS,
): boolean {
  if (!expiry) {
    return true;
  }
  return expiry.getTime() - now.getTime() <= leadMs;
}

export function nextCursorAfterWatch(input: {
  existingHistoryId: string | null;
  watch: { historyId: string; expiration: Date };
}): { historyId: string; watchExpiry: Date } {
  return {
    historyId: input.existingHistoryId ?? input.watch.historyId,
    watchExpiry: input.watch.expiration,
  };
}
