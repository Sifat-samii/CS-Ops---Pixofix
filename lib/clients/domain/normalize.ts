import { z } from "zod";

import { CLIENT_ERRORS } from "./errors";

export { CLIENT_ERRORS };

export type ClientContactKind = "POC" | "CC" | "INTERNAL";

const emailSchema = z.email();

const COUNTRY_ALIASES: Record<string, string> = {
  uk: "UK",
  usa: "USA",
  us: "USA",
  canada: "Canada",
  australia: "Australia",
  norway: "Norway",
  "new zealand": "New Zealand",
  "new zealand / auckland": "New Zealand",
};

const IANA_BY_ZONE_AND_COUNTRY: Record<string, string> = {
  "GMT|UK": "Europe/London",
  "BST|UK": "Europe/London",
  "EST|USA": "America/New_York",
  "EDT|USA": "America/New_York",
  "PST|USA": "America/Los_Angeles",
  "PDT|USA": "America/Los_Angeles",
  "CST|USA": "America/Chicago",
  "CDT|USA": "America/Chicago",
  "EDT|Canada": "America/Toronto",
  "EST|Canada": "America/Toronto",
  "NZST|New Zealand": "Pacific/Auckland",
  "NZDT|New Zealand": "Pacific/Auckland",
  "AEST|Australia": "Australia/Sydney",
  "AEDT|Australia": "Australia/Sydney",
  "CEST|Norway": "Europe/Oslo",
  "CET|Norway": "Europe/Oslo",
};

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function requireInternalName(value: string | null | undefined): string {
  const trimmed = collapseWhitespace(value ?? "");
  if (trimmed === "" || trimmed.length > 128) {
    throw new Error(CLIENT_ERRORS.INVALID_INTERNAL_NAME);
  }
  return trimmed;
}

export function normalizeOptionalClientText(
  value: string | null | undefined,
  maxLength: number,
  message: string = CLIENT_ERRORS.INVALID_NOTES,
): string | null {
  const trimmed = collapseWhitespace(value ?? "");
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length > maxLength) {
    throw new Error(message);
  }
  return trimmed;
}

export function normalizeClientCountry(
  value: string | null | undefined,
): string | null {
  const trimmed = collapseWhitespace(value ?? "");
  if (trimmed === "") {
    return null;
  }
  const mapped = COUNTRY_ALIASES[trimmed.toLowerCase()];
  if (mapped) {
    return mapped;
  }
  return normalizeOptionalClientText(
    trimmed,
    64,
    CLIENT_ERRORS.INVALID_COUNTRY,
  );
}

export function normalizeClientTimeZone(
  value: string | null | undefined,
): string | null {
  const trimmed = collapseWhitespace(value ?? "");
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length > 32) {
    throw new Error(CLIENT_ERRORS.INVALID_TIME_ZONE);
  }
  return trimmed.toUpperCase();
}

export function normalizeOptionalClientEmail(
  value: string | null | undefined,
): string | null {
  const trimmed = collapseWhitespace(value ?? "").replace(/^<|>$/g, "");
  if (trimmed === "") {
    return null;
  }
  const parsed = emailSchema.safeParse(trimmed.toLowerCase());
  if (!parsed.success) {
    throw new Error(CLIENT_ERRORS.INVALID_EMAIL);
  }
  return parsed.data;
}

export function tryNormalizeClientEmail(
  value: string | null | undefined,
): string | null {
  try {
    return normalizeOptionalClientEmail(value);
  } catch {
    return null;
  }
}

export function clientIsComplete(
  contacts: ReadonlyArray<{ email: string | null | undefined }>,
): boolean {
  return contacts.some((contact) => {
    const email = contact.email?.trim() ?? "";
    return email !== "";
  });
}

export function ianaTimeZone(
  timeZone: string | null | undefined,
  country: string | null | undefined,
): string | null {
  const zone = normalizeClientTimeZone(timeZone);
  const mappedCountry = normalizeClientCountry(country);
  if (!zone || !mappedCountry) {
    return null;
  }
  return IANA_BY_ZONE_AND_COUNTRY[`${zone}|${mappedCountry}`] ?? null;
}

const INCLUDE_EMAIL =
  /\binclude\s+([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;
const BARE_EMAIL = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

export function parseClientNotes(value: string | null | undefined): {
  houseAccount: boolean;
  notes: string | null;
  internalEmails: string[];
} {
  let remaining = collapseWhitespace(value ?? "");
  const houseAccount = /\bhouse account\b/i.test(remaining);
  if (houseAccount) {
    remaining = remaining
      .replace(/\bhouse account\b\.?/gi, " ")
      .replace(/^[\s,.;:-]+/, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  const internalEmails: string[] = [];
  remaining = remaining.replace(INCLUDE_EMAIL, (_match, email: string) => {
    const normalized = tryNormalizeClientEmail(email);
    if (normalized && !internalEmails.includes(normalized)) {
      internalEmails.push(normalized);
    }
    return " ";
  });
  remaining = collapseWhitespace(remaining);

  if (BARE_EMAIL.test(remaining)) {
    const normalized = tryNormalizeClientEmail(remaining);
    if (normalized && !internalEmails.includes(normalized)) {
      internalEmails.push(normalized);
    }
    remaining = "";
  }

  return {
    houseAccount,
    notes: remaining === "" ? null : remaining,
    internalEmails,
  };
}

export type ParsedAddress = {
  name: string | null;
  email: string | null;
};

export function parseAddressList(value: string | null | undefined): ParsedAddress[] {
  const source = (value ?? "").replace(/\r/g, "\n").trim();
  if (source === "") {
    return [];
  }

  const parts = source
    .split(/[\n,;]+/)
    .map((part) => collapseWhitespace(part))
    .filter((part) => part !== "");

  const addresses: ParsedAddress[] = [];
  for (const part of parts) {
    const angled = /^(.*?)<([^>]+)>/.exec(part);
    if (angled) {
      const email = tryNormalizeClientEmail(angled[2]);
      if (!email) {
        continue;
      }
      const rawName = collapseWhitespace(angled[1] ?? "").replace(/^["']|["']$/g, "");
      addresses.push({
        name: rawName === "" ? null : rawName,
        email,
      });
      continue;
    }

    const email = tryNormalizeClientEmail(part.replace(/^<|>$/g, ""));
    if (email) {
      addresses.push({ name: null, email });
    }
  }

  return addresses;
}
