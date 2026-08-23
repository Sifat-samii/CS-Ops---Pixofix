export const PRESENCE_TTL_MS = 20_000;

export type PresenceState = "VIEWING" | "REPLYING";

export function isFreshPresence(updatedAt: Date, now: Date): boolean {
  return now.getTime() - updatedAt.getTime() < PRESENCE_TTL_MS;
}

export function formatPresenceLine(input: {
  name: string;
  state: PresenceState;
}): string {
  if (input.state === "REPLYING") {
    return `${input.name} is drafting a reply`;
  }
  return `${input.name} is viewing this ticket`;
}

export function isReplyBlockedByPresence(
  rows: ReadonlyArray<{ state: PresenceState }>,
): boolean {
  return rows.some((row) => row.state === "REPLYING");
}
