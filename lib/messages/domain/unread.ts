export function isConversationUnread(input: {
  lastReadAt: Date | null;
  otherCreatedAt: Date | null;
}): boolean {
  return (
    input.otherCreatedAt != null &&
    (input.lastReadAt == null || input.otherCreatedAt > input.lastReadAt)
  );
}
