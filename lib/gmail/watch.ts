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
  const withCode = error as { code?: unknown; response?: { status?: unknown } };
  if (withCode.code === 404 || withCode.code === "404") {
    return true;
  }
  return withCode.response?.status === 404;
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
