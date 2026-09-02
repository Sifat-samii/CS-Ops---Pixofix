import { describe, expect, it } from "vitest";

import {
  isQueuedWorkTicket,
  rolesAssignableBySource,
} from "../../lib/tickets/domain/assignment";

describe("rolesAssignableBySource", () => {
  it("lets an Admin or an executive take a ticket themselves", () => {
    expect([...rolesAssignableBySource("SELF")].sort()).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
  });

  it("keeps round robin executive-only so shift coverage still holds", () => {
    expect(rolesAssignableBySource("AUTO")).toEqual(["CS_EXECUTIVE"]);
  });

  it("keeps Admin-directed routing executive-only", () => {
    expect(rolesAssignableBySource("ADMIN")).toEqual(["CS_EXECUTIVE"]);
  });
});

describe("isQueuedWorkTicket", () => {
  it("accepts actionable work that is not closed", () => {
    expect(isQueuedWorkTicket({ actionable: true, status: "OPEN" })).toBe(true);
    expect(isQueuedWorkTicket({ actionable: true, status: "RESOLVED" })).toBe(
      true,
    );
  });

  it("rejects noise and closed tickets", () => {
    expect(isQueuedWorkTicket({ actionable: false, status: "OPEN" })).toBe(
      false,
    );
    expect(isQueuedWorkTicket({ actionable: true, status: "CLOSED" })).toBe(
      false,
    );
  });
});
