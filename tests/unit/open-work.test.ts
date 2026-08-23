import { describe, expect, it } from "vitest";

import { isOpenAssignedWork } from "../../lib/handover/domain/open-work";

describe("isOpenAssignedWork", () => {
  it.each([
    "NEW",
    "OPEN",
    "IN_PROGRESS",
    "PENDING_CUSTOMER",
    "ON_HOLD",
    "RESOLVED",
  ])("treats actionable %s tickets as open assigned work", (status) => {
    expect(isOpenAssignedWork({ actionable: true, status })).toBe(true);
  });

  it("does not treat a closed ticket as open assigned work", () => {
    expect(isOpenAssignedWork({ actionable: true, status: "CLOSED" })).toBe(
      false,
    );
  });

  it("does not treat noise as open assigned work", () => {
    expect(isOpenAssignedWork({ actionable: false, status: "OPEN" })).toBe(
      false,
    );
  });
});
