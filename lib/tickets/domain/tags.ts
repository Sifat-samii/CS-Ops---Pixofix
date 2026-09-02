const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 32;

/**
 * Normalizes ticket tags from a comma-separated input.
 */
export function parseTicketTags(input: string): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const segment of input.split(",")) {
    const tag = segment.trim().toLowerCase();
    if (tag === "") {
      continue;
    }
    if (tag.length > MAX_TAG_LENGTH) {
      throw new Error("Each tag must be 32 characters or fewer.");
    }
    if (seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    unique.push(tag);
    if (unique.length > MAX_TAGS) {
      throw new Error("Use no more than 20 tags.");
    }
  }

  return unique;
}
