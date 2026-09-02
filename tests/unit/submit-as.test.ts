import { describe, expect, it } from "vitest";

import {
  conversationSubmit,
  submitAsOptions,
} from "../../lib/tickets/domain/submit-as";

describe("submit as status options", () => {
  it("lists the current status first, then allowed Open / Pending / On hold / Solved targets", () => {
    expect(submitAsOptions("NEW")).toEqual([
      "NEW",
      "OPEN",
      "PENDING_CUSTOMER",
      "ON_HOLD",
      "RESOLVED",
    ]);
    expect(submitAsOptions("OPEN")).toEqual([
      "OPEN",
      "PENDING_CUSTOMER",
      "ON_HOLD",
      "RESOLVED",
    ]);
    expect(submitAsOptions("PENDING_CUSTOMER")).toEqual([
      "PENDING_CUSTOMER",
      "OPEN",
      "RESOLVED",
    ]);
    expect(submitAsOptions("ON_HOLD")).toEqual([
      "ON_HOLD",
      "OPEN",
      "PENDING_CUSTOMER",
      "RESOLVED",
    ]);
    expect(submitAsOptions("RESOLVED")).toEqual(["RESOLVED", "OPEN"]);
  });

  it("never offers Closed as a submit-as destination", () => {
    expect(submitAsOptions("OPEN")).not.toContain("CLOSED");
    expect(submitAsOptions("RESOLVED")).not.toContain("CLOSED");
    expect(submitAsOptions("CLOSED")).toEqual([]);
  });

  it("sends afterStatus with a reply or note only when the selection differs from current", () => {
    expect(conversationSubmit("OPEN", "OPEN").afterStatus).toBeUndefined();
    expect(conversationSubmit("OPEN", "PENDING_CUSTOMER").afterStatus).toBe(
      "PENDING_CUSTOMER",
    );
    expect(conversationSubmit("NEW", "OPEN").afterStatus).toBe("OPEN");
  });

  it("disables Submit as when the selected status is unchanged", () => {
    expect(conversationSubmit("OPEN", "OPEN").canSubmitAs).toBe(false);
    expect(conversationSubmit("OPEN", "PENDING_CUSTOMER").canSubmitAs).toBe(
      true,
    );
  });
});
