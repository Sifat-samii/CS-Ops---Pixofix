import { MESSAGES_ERRORS } from "./errors";

export function sortPair(
  a: string,
  b: string,
): { userIdLow: string; userIdHigh: string } {
  if (a === b) {
    throw new Error(MESSAGES_ERRORS.INVALID_DM);
  }

  if (a < b) {
    return { userIdLow: a, userIdHigh: b };
  }

  return { userIdLow: b, userIdHigh: a };
}
