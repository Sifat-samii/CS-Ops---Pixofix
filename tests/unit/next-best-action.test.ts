import { describe, expect, it } from "vitest";

import type { PlayRankInput } from "../../lib/tickets/domain/desk-play";
import {
  claimAllowed,
  isNextBestActionKind,
  pagePrimaryKind,
  ticketNextBestAction,
} from "../../lib/tickets/domain/next-best-action";
import type { TicketStatus } from "../../lib/tickets/domain/status";

const now = new Date("2026-09-01T08:00:00.000Z");

function ticket(
  partial: Partial<PlayRankInput> &
    Pick<PlayRankInput, "id"> & { status?: TicketStatus; hasFiles?: boolean },
) {
  const { status = "OPEN", hasFiles = false, ...rank } = partial;
  const input: PlayRankInput = {
    createdAt: new Date("2026-09-01T00:00:00.000Z"),
    firstResponseDueAt: new Date("2026-09-01T12:00:00.000Z"),
    resolutionDueAt: new Date("2026-09-02T08:00:00.000Z"),
    firstRespondedAt: null,
    clientDueAt: null,
    unreadInbound: false,
    category: "COMMUNICATION",
    houseAccount: false,
    ianaTimeZone: null,
    ...rank,
  };
  return { ...input, status, hasFiles };
}

describe("pagePrimaryKind", () => {
  it("Present beats handover", () => {
    expect(
      pagePrimaryKind({
        clockAction: "present",
        incomingHandovers: 2,
        blocksSignOff: true,
        liveCount: 0,
      }),
    ).toBe("PRESENT");
  });

  it("handover beats live", () => {
    expect(
      pagePrimaryKind({
        clockAction: "signOff",
        incomingHandovers: 1,
        blocksSignOff: false,
        liveCount: 3,
      }),
    ).toBe("ACCEPT_HANDOVER");
  });

  it("sign-off blocked is not primary while liveCount > 0", () => {
    expect(
      pagePrimaryKind({
        clockAction: "signOff",
        incomingHandovers: 0,
        blocksSignOff: true,
        liveCount: 2,
      }),
    ).toBeNull();
  });

  it("liveCount 0 + blocksSignOff is BLOCKED_SIGNOFF", () => {
    expect(
      pagePrimaryKind({
        clockAction: "signOff",
        incomingHandovers: 0,
        blocksSignOff: true,
        liveCount: 0,
      }),
    ).toBe("BLOCKED_SIGNOFF");
  });

  it("idle on shift with no blockers is CLAIM_UNASSIGNED", () => {
    expect(
      pagePrimaryKind({
        clockAction: "signOff",
        incomingHandovers: 0,
        blocksSignOff: false,
        liveCount: 0,
      }),
    ).toBe("CLAIM_UNASSIGNED");
  });

  it("does not push Claim when signed off", () => {
    expect(
      pagePrimaryKind({
        clockAction: "signedOff",
        incomingHandovers: 0,
        blocksSignOff: false,
        liveCount: 0,
      }),
    ).toBeNull();
  });
});

describe("claimAllowed", () => {
  it("is false until Present is pressed", () => {
    expect(claimAllowed("present")).toBe(false);
  });

  it("is true when on shift after Present", () => {
    expect(claimAllowed("signOff")).toBe(true);
  });
});

describe("isNextBestActionKind", () => {
  it("accepts a ticket step and rejects unsafe query junk", () => {
    expect(isNextBestActionKind("SEND_FIRST_RESPONSE")).toBe(true);
    expect(isNextBestActionKind("javascript:alert(1)")).toBe(false);
  });
});

describe("ticketNextBestAction", () => {
  it("matches first: first response, then due, files, warn, delivery, else open", () => {
    expect(ticketNextBestAction(ticket({ id: "first" }), now)).toEqual({
      kind: "SEND_FIRST_RESPONSE",
      sopCode: "SOP-CS-01",
      reason: "Send a first response",
    });

    expect(
      ticketNextBestAction(
        ticket({
          id: "due",
          firstRespondedAt: now,
          category: "NEW_ORDER",
          clientDueAt: null,
        }),
        now,
      ),
    ).toEqual({
      kind: "SET_CLIENT_DUE",
      sopCode: "SOP-CS-01",
      reason: "Set a client due date",
    });

    expect(
      ticketNextBestAction(
        ticket({
          id: "files",
          firstRespondedAt: now,
          category: "REVISION",
          clientDueAt: new Date("2026-09-02T08:00:00.000Z"),
          hasFiles: true,
        }),
        now,
      ),
    ).toEqual({
      kind: "REVIEW_FILES",
      sopCode: "SOP-CS-03",
      reason: "Review attached files",
    });

    expect(
      ticketNextBestAction(
        ticket({
          id: "warn",
          firstRespondedAt: now,
          resolutionDueAt: new Date("2026-09-01T08:30:00.000Z"),
        }),
        now,
      ),
    ).toEqual({
      kind: "WARN_OR_CHASE",
      sopCode: "SOP-CS-02",
      reason: "Warn or chase before the clock",
    });

    expect(
      ticketNextBestAction(
        ticket({
          id: "delivery",
          status: "OPEN",
          firstRespondedAt: now,
          category: "NEW_ORDER",
          clientDueAt: new Date("2026-09-02T08:00:00.000Z"),
          firstResponseDueAt: new Date("2026-09-01T12:00:00.000Z"),
          resolutionDueAt: new Date("2026-09-02T08:00:00.000Z"),
        }),
        now,
      ),
    ).toEqual({
      kind: "SEND_DELIVERY_REPLY",
      sopCode: "SOP-CS-02",
      reason: "Send the delivery reply",
    });

    expect(
      ticketNextBestAction(
        ticket({
          id: "open",
          firstRespondedAt: now,
        }),
        now,
      ),
    ).toEqual({
      kind: "OPEN_TICKET",
      sopCode: null,
      reason: "Open this ticket",
    });
  });
});
