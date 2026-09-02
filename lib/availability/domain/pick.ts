import { AUTO_ASSIGN_LOAD_CAP } from "../../tickets/domain/auto-assign";
import type { OnlineAssigneeCandidate } from "./status";

export function pickOnlineAssignee(
  candidates: OnlineAssigneeCandidate[],
): OnlineAssigneeCandidate | null {
  const eligible = candidates.filter(
    (candidate) => candidate.openCount < AUTO_ASSIGN_LOAD_CAP,
  );
  if (eligible.length === 0) {
    return null;
  }
  return [...eligible].sort((left, right) => {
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
