import { describe, expect, it } from "vitest";

import { assertHumanInitiatedClientReply } from "../../lib/tickets/domain/outbound-policy";

describe("assertHumanInitiatedClientReply", () => {
  it("passes when actor and ticket are present", () => {
    expect(() =>
      assertHumanInitiatedClientReply({
        actorId: "user_1",
        ticketId: "ticket_1",
      }),
    ).not.toThrow();
  });

  it("rejects missing actor", () => {
    expect(() =>
      assertHumanInitiatedClientReply({ actorId: "", ticketId: "ticket_1" }),
    ).toThrow(/actor/i);
  });

  it("rejects missing ticket id", () => {
    expect(() =>
      assertHumanInitiatedClientReply({ actorId: "user_1", ticketId: "" }),
    ).toThrow(/ticket id/i);
  });
});
