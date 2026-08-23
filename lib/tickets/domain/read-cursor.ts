export function hasUnreadInbound(input: {
  latestInboundAt: Date | null;
  lastReadAt: Date | null;
}): boolean {
  if (!input.latestInboundAt) {
    return false;
  }
  if (!input.lastReadAt) {
    return true;
  }
  return input.latestInboundAt.getTime() > input.lastReadAt.getTime();
}
