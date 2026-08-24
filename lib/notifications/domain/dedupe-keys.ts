export function assignDedupeKey(ticketId: string, userId: string): string {
  return `assign:${ticketId}:${userId}`;
}

export function inboundDedupeKey(
  ticketId: string,
  userId: string,
  gmailMessageId: string,
): string {
  return `inbound:${ticketId}:${userId}:${gmailMessageId}`;
}

export function reopenDedupeKey(
  ticketId: string,
  userId: string,
  fromStatus: string,
): string {
  return `reopen:${ticketId}:${userId}:${fromStatus}`;
}

export function slaBreachDedupeKey(
  ticketId: string,
  userId: string,
  kind: string,
): string {
  return `sla:${ticketId}:${userId}:${kind}`;
}

export function handoverReceivedKey(handoverId: string): string {
  return `handover:received:${handoverId}`;
}

export function handoverAcceptedKey(handoverId: string): string {
  return `handover:accepted:${handoverId}`;
}

export function handoverDeclinedKey(handoverId: string): string {
  return `handover:declined:${handoverId}`;
}

export function messageMentionDedupeKey(messageId: string, userId: string): string {
  return `message-mention:${messageId}:${userId}`;
}
