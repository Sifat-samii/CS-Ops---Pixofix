const TICKET_NUMBER_PATTERN =
  /(?:\[?\s*#?\s*(PXC-\d{6})\s*\]?|\b(PXC-\d{6})\b)/i;

export function parseTicketNumberFromSubject(subject: string): string | null {
  const match = subject.match(TICKET_NUMBER_PATTERN);
  const captured = match?.[1] ?? match?.[2];
  if (!captured) {
    return null;
  }
  return captured.toUpperCase();
}
