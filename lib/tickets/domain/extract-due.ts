const EXPLICIT_TZ_PATTERN =
  /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*(?:by\s+)?(\d{1,2})\s*(AM|PM)\s*(PST|PDT|EST|EDT|UTC|GMT)\b/i;

const DUE_LABEL_PATTERN =
  /\b(?:due\s*date|deliver\s*by|due\s*by|needed\s*by|please\s+deliver\s+by)[:\s]*([^.!?\n]+)/i;

const DUE_CUE_PATTERN =
  /\b(?:due\s*date|deliver\s*by|due\s*by|needed\s*by|please\s+deliver\s+by)\b|\b(?:tomorrow\s+)?at\s+\d{1,2}\s*(?:AM|PM)\b/i;

const TZ_OFFSET_HOURS: Record<string, number> = {
  PST: -8,
  PDT: -7,
  EST: -5,
  EDT: -4,
  UTC: 0,
  GMT: 0,
};

function parseExplicitDue(text: string, sentAt: Date): Date | null {
  const match = EXPLICIT_TZ_PATTERN.exec(text);
  if (!match) {
    return null;
  }

  const month = Number.parseInt(match[1], 10);
  const day = Number.parseInt(match[2], 10);
  const year = match[3]
    ? Number.parseInt(match[3], 10)
    : sentAt.getUTCFullYear();
  let hour = Number.parseInt(match[4], 10);
  const ampm = match[5].toUpperCase();
  const tz = match[6].toUpperCase();
  const offset = TZ_OFFSET_HOURS[tz];

  if (offset === undefined) {
    return null;
  }

  if (ampm === "PM" && hour !== 12) {
    hour += 12;
  }
  if (ampm === "AM" && hour === 12) {
    hour = 0;
  }

  const utcHour = hour - offset;
  return new Date(Date.UTC(year, month - 1, day, utcHour, 0, 0, 0));
}

function extractDueLabel(text: string): string | null {
  const dueMatch = DUE_LABEL_PATTERN.exec(text);
  if (dueMatch?.[1]) {
    return dueMatch[1].trim();
  }

  const timeMatch = text.match(/[^.!?\n]*\d{1,2}\s*(?:AM|PM)[^.!?\n]*/i);
  return timeMatch?.[0].trim() ?? null;
}

export function extractClientDue(
  text: string,
  sentAt: Date,
): { clientDueAt: Date | null; clientDueLabel: string | null } {
  const clientDueAt = parseExplicitDue(text, sentAt);
  if (clientDueAt) {
    return { clientDueAt, clientDueLabel: null };
  }

  if (DUE_CUE_PATTERN.test(text)) {
    const clientDueLabel = extractDueLabel(text);
    if (clientDueLabel) {
      return { clientDueAt: null, clientDueLabel };
    }
  }

  return { clientDueAt: null, clientDueLabel: null };
}
