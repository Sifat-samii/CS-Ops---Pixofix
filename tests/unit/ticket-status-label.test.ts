import { describe, expect, it } from "vitest";

import { statusLabel } from "../../lib/tickets/domain/status-label";

describe("statusLabel", () => {
  it("uses Solved for RESOLVED and keeps the other operational names", () => {
    expect(statusLabel("NEW")).toBe("New");
    expect(statusLabel("OPEN")).toBe("Open");
    expect(statusLabel("PENDING_CUSTOMER")).toBe("Pending");
    expect(statusLabel("ON_HOLD")).toBe("On hold");
    expect(statusLabel("RESOLVED")).toBe("Solved");
    expect(statusLabel("CLOSED")).toBe("Closed");
  });
});
