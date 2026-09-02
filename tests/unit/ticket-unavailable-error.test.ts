import { describe, expect, it } from "vitest";

import { isUnavailableTicketError } from "../../lib/tickets/server/ticket-service";

describe("isUnavailableTicketError", () => {
  it("treats a missing or inaccessible ticket as unavailable", () => {
    expect(isUnavailableTicketError(new Error("Ticket not found"))).toBe(true);
    expect(
      isUnavailableTicketError(
        new Error("Ticket is not assigned to this CS Executive"),
      ),
    ).toBe(true);
  });

  it("does not treat a Prisma column error as a missing ticket", () => {
    expect(
      isUnavailableTicketError(
        new Error(
          "The column `TicketMessage.ccAddresses` does not exist in the current database.",
        ),
      ),
    ).toBe(false);
  });
});
