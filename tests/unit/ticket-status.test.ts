import { describe, expect, it } from "vitest";

import {
  assertTransition,
  canTransition,
  statusAfterAgentReply,
  statusAfterCustomerReply,
  TICKET_STATUSES,
} from "../../lib/tickets/domain/status";

describe("ticket status machine", () => {
  it("uses New, Open, Pending, On hold, Solved, and Closed only", () => {
    expect(TICKET_STATUSES).toEqual([
      "NEW",
      "OPEN",
      "PENDING_CUSTOMER",
      "ON_HOLD",
      "RESOLVED",
      "CLOSED",
    ]);
  });

  it("allows the operational happy path", () => {
    expect(canTransition("NEW", "OPEN")).toBe(true);
    expect(canTransition("OPEN", "PENDING_CUSTOMER")).toBe(true);
    expect(canTransition("PENDING_CUSTOMER", "RESOLVED")).toBe(true);
    expect(canTransition("RESOLVED", "CLOSED")).toBe(true);
  });

  it("forbids illegal transitions", () => {
    expect(canTransition("NEW", "NEW")).toBe(false);
    expect(canTransition("CLOSED", "RESOLVED")).toBe(false);
    expect(canTransition("CLOSED", "OPEN")).toBe(false);
    expect(() => assertTransition("CLOSED", "PENDING_CUSTOMER")).toThrow(
      /CLOSED to PENDING_CUSTOMER/,
    );
    expect(() => assertTransition("CLOSED", "OPEN")).toThrow(/CLOSED to OPEN/);
  });

  it("reopens solved tickets when the customer replies and leaves closed tickets closed", () => {
    expect(statusAfterCustomerReply("RESOLVED")).toBe("OPEN");
    expect(statusAfterCustomerReply("CLOSED")).toBe("CLOSED");
    expect(statusAfterCustomerReply("OPEN")).toBe("OPEN");
  });

  it("opens a New ticket when the agent replies without Submit as", () => {
    expect(statusAfterAgentReply("NEW")).toBe("OPEN");
    expect(statusAfterAgentReply("OPEN")).toBe("OPEN");
    expect(statusAfterAgentReply("PENDING_CUSTOMER")).toBe("PENDING_CUSTOMER");
  });
});
