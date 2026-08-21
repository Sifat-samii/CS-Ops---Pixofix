import { MESSAGES_ERRORS } from "./errors";

export function normalizeChannelName(raw: string): string {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (normalized.length < 2 || normalized.length > 80) {
    throw new Error(MESSAGES_ERRORS.NAME_TOO_SHORT);
  }

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(normalized)) {
    throw new Error(MESSAGES_ERRORS.INVALID_NAME);
  }

  return normalized;
}
