import { describe, expect, it } from "vitest";

import {
  assertTransition,
  canTransition,
  statusForBoardColumn,
} from "../../lib/tickets/domain/status";

describe("ON_HOLD ticket status", () => {
  it("allows OPEN and IN_PROGRESS to move to ON_HOLD", () => {
    expect(canTransition("OPEN", "ON_HOLD")).toBe(true);
    expect(canTransition("IN_PROGRESS", "ON_HOLD")).toBe(true);
  });

  it("allows ON_HOLD to resume active work", () => {
    expect(canTransition("ON_HOLD", "OPEN")).toBe(true);
    expect(canTransition("ON_HOLD", "IN_PROGRESS")).toBe(true);
    expect(canTransition("ON_HOLD", "PENDING_CUSTOMER")).toBe(true);
  });

  it("forbids NEW to skip straight to ON_HOLD without opening", () => {
    expect(canTransition("NEW", "ON_HOLD")).toBe(true);
    expect(canTransition("CLOSED", "ON_HOLD")).toBe(false);
    expect(() => assertTransition("CLOSED", "ON_HOLD")).toThrow(
      /CLOSED to ON_HOLD/,
    );
  });

  it("maps board columns to target statuses", () => {
    expect(statusForBoardColumn("NEW_OPEN")).toBe("OPEN");
    expect(statusForBoardColumn("IN_PROGRESS")).toBe("IN_PROGRESS");
    expect(statusForBoardColumn("PENDING_CUSTOMER")).toBe("PENDING_CUSTOMER");
    expect(statusForBoardColumn("ON_HOLD")).toBe("ON_HOLD");
  });
});
