const REF_PATTERNS = [
  /Pixofix Ref:\s*(\d+|[A-Za-z0-9-]+)/i,
  /Ref:\s*(\d+|[A-Za-z0-9-]+)/i,
  /Order:\s*(\d+|[A-Za-z0-9-]+)/i,
] as const;

export function extractProjectReference(
  subject: string,
  textBody: string,
): string | null {
  const combined = `${subject}\n${textBody}`;

  for (const pattern of REF_PATTERNS) {
    const match = pattern.exec(combined);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}
