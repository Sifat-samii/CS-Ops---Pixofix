import type { OnlineAssigneeCandidate } from "./status";

export function pickOnlineAssignee(
  candidates: OnlineAssigneeCandidate[],
): OnlineAssigneeCandidate | null {
  if (candidates.length === 0) {
    return null;
  }
  return [...candidates].sort((left, right) => {
    if (left.openCount !== right.openCount) {
      return left.openCount - right.openCount;
    }
    const onlineDelta = left.onlineSince.getTime() - right.onlineSince.getTime();
    if (onlineDelta !== 0) {
      return onlineDelta;
    }
    return left.name.localeCompare(right.name);
  })[0] ?? null;
}
