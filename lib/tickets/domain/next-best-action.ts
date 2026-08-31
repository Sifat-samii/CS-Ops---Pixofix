import {
  clockRemainingMs,
  type PlayRankInput,
} from "./desk-play";
import type { TicketStatus } from "./status";

const WARN_WINDOW_MS = 60 * 60 * 1000;

export type NextBestActionKind =
  | "PRESENT"
  | "ACCEPT_HANDOVER"
  | "BLOCKED_SIGNOFF"
  | "CLAIM_UNASSIGNED"
  | "SEND_FIRST_RESPONSE"
  | "SET_CLIENT_DUE"
  | "REVIEW_FILES"
  | "WARN_OR_CHASE"
  | "SEND_DELIVERY_REPLY"
  | "OPEN_TICKET";

export type NextBestAction = {
  kind: NextBestActionKind;
  sopCode: string | null;
  reason: string;
};

const NEXT_BEST_ACTION_KINDS: readonly NextBestActionKind[] = [
  "PRESENT",
  "ACCEPT_HANDOVER",
  "BLOCKED_SIGNOFF",
  "CLAIM_UNASSIGNED",
  "SEND_FIRST_RESPONSE",
  "SET_CLIENT_DUE",
  "REVIEW_FILES",
  "WARN_OR_CHASE",
  "SEND_DELIVERY_REPLY",
  "OPEN_TICKET",
];

export function isNextBestActionKind(
  value: string,
): value is NextBestActionKind {
  return (NEXT_BEST_ACTION_KINDS as readonly string[]).includes(value);
}

type PagePrimaryInput = {
  clockAction: string;
  incomingHandovers: number;
  blocksSignOff: boolean;
  liveCount: number;
};

export function pagePrimaryKind(input: PagePrimaryInput): NextBestActionKind | null {
  if (input.clockAction === "present") {
    return "PRESENT";
  }
  if (input.incomingHandovers > 0) {
    return "ACCEPT_HANDOVER";
  }
  if (input.blocksSignOff && input.liveCount === 0) {
    return "BLOCKED_SIGNOFF";
  }
  if (input.liveCount === 0 && claimAllowed(input.clockAction)) {
    return "CLAIM_UNASSIGNED";
  }
  return null;
}

export function claimAllowed(clockAction: string): boolean {
  return clockAction === "signOff";
}

export function ticketNextBestAction(
  input: PlayRankInput & { status: TicketStatus; hasFiles: boolean },
  now: Date,
): NextBestAction {
  if (!input.firstRespondedAt) {
    return {
      kind: "SEND_FIRST_RESPONSE",
      sopCode: "SOP-CS-01",
      reason: "Send a first response",
    };
  }
  if (
    (input.category === "NEW_ORDER" || input.category === "REVISION") &&
    !input.clientDueAt
  ) {
    return {
      kind: "SET_CLIENT_DUE",
      sopCode: "SOP-CS-01",
      reason: "Set a client due date",
    };
  }
  if (
    (input.category === "NEW_ORDER" || input.category === "REVISION") &&
    input.hasFiles
  ) {
    return {
      kind: "REVIEW_FILES",
      sopCode: "SOP-CS-03",
      reason: "Review attached files",
    };
  }
  if (clockRemainingMs(input, now) <= WARN_WINDOW_MS) {
    return {
      kind: "WARN_OR_CHASE",
      sopCode: "SOP-CS-02",
      reason: "Warn or chase before the clock",
    };
  }
  if (
    input.status === "OPEN" &&
    (input.category === "NEW_ORDER" || input.category === "REVISION") &&
    input.firstRespondedAt
  ) {
    return {
      kind: "SEND_DELIVERY_REPLY",
      sopCode: "SOP-CS-02",
      reason: "Send the delivery reply",
    };
  }
  return {
    kind: "OPEN_TICKET",
    sopCode: null,
    reason: "Open this ticket",
  };
}
