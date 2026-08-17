import { describe, expect, it } from "vitest";

import {
  assertTransition,
  canTransition,
  statusAfterCustomerReply,
} from "../../lib/tickets/domain/status";

describe("ticket status machine", () => {
  it("allows the operational happy path", () => {
    expect(canTransition("NEW", "OPEN")).toBe(true);
    expect(canTransition("OPEN", "IN_PROGRESS")).toBe(true);
    expect(canTransition("IN_PROGRESS", "PENDING_CUSTOMER")).toBe(true);
    expect(canTransition("PENDING_CUSTOMER", "RESOLVED")).toBe(true);
    expect(canTransition("RESOLVED", "CLOSED")).toBe(true);
  });

  it("forbids illegal transitions", () => {
    expect(canTransition("NEW", "NEW")).toBe(false);
    expect(canTransition("CLOSED", "RESOLVED")).toBe(false);
    expect(canTransition("CLOSED", "IN_PROGRESS")).toBe(false);
    expect(() => assertTransition("CLOSED", "PENDING_CUSTOMER")).toThrow(
      /CLOSED to PENDING_CUSTOMER/,
    );
  });

  it("reopens resolved or closed tickets when the customer replies", () => {
    expect(statusAfterCustomerReply("RESOLVED")).toBe("OPEN");
    expect(statusAfterCustomerReply("CLOSED")).toBe("OPEN");
    expect(statusAfterCustomerReply("IN_PROGRESS")).toBe("IN_PROGRESS");
  });
});
