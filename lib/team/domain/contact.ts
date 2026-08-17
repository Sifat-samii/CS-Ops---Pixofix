import { z } from "zod";

import { TEAM_ERRORS } from "./errors";

const emailSchema = z.email();

export { TEAM_ERRORS };

export function normalizeOptionalEmail(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    return null;
  }
  const parsed = emailSchema.safeParse(trimmed.toLowerCase());
  if (!parsed.success) {
    throw new Error(TEAM_ERRORS.INVALID_EMAIL);
  }
  return parsed.data;
}

export function normalizeOptionalPhone(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length > 32) {
    throw new Error(TEAM_ERRORS.INVALID_PHONE);
  }
  return trimmed;
}

export function parseJoiningDateInput(value: string | null | undefined): Date | null {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error(TEAM_ERRORS.INVALID_JOINING_DATE);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error(TEAM_ERRORS.INVALID_JOINING_DATE);
  }
  return date;
}

export function requireTrimmedText(
  value: string | null | undefined,
  message: string,
): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    throw new Error(message);
  }
  return trimmed;
}

export function normalizeOptionalProfileText(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length > 128) {
    throw new Error(TEAM_ERRORS.INVALID_PROFILE_TEXT);
  }
  return trimmed;
}

export function splitPersonName(name: string): {
  firstName: string;
  lastName: string;
} {
  const trimmed = name.trim();
  const space = trimmed.indexOf(" ");
  if (space === -1) {
    return { firstName: trimmed, lastName: "" };
  }
  return {
    firstName: trimmed.slice(0, space),
    lastName: trimmed.slice(space + 1).trim(),
  };
}

export function composePersonName(firstName: string, lastName: string): string {
  const first = firstName.trim();
  const last = lastName.trim();
  if (first === "") {
    throw new Error(TEAM_ERRORS.INVALID_NAME);
  }
  return last === "" ? first : `${first} ${last}`;
}
