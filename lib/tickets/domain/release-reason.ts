export const RELEASE_REASON_MIN = 8;
export const RELEASE_REASON_MAX = 280;

export function parseReleaseReason(input: unknown): string {
  const reason = typeof input === "string" ? input.trim() : "";
  if (reason.length < RELEASE_REASON_MIN) {
    throw new Error("Write a short reason before releasing this ticket.");
  }
  if (reason.length > RELEASE_REASON_MAX) {
    throw new Error("Keep the release reason to 280 characters.");
  }
  return reason;
}
