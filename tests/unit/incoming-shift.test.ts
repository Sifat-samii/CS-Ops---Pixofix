import { describe, expect, it } from "vitest";

import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import { incomingShiftId } from "../../lib/handover/domain/incoming-shift";

describe("incomingShiftId", () => {
  it("keeps Evening incoming through the end of Morning", () => {
    expect(incomingShiftId([...BASE_SHIFTS], "14:59")).toBe(
      "shift-evening",
    );
  });

  it("switches to Night incoming when Evening starts", () => {
    expect(incomingShiftId([...BASE_SHIFTS], "15:00")).toBe("shift-night");
  });

  it("wraps to Morning incoming when Night starts", () => {
    expect(incomingShiftId([...BASE_SHIFTS], "23:00")).toBe("shift-morning");
  });

  it("returns null when no shift is running", () => {
    expect(
      incomingShiftId(
        [{ id: "day", startTime: "09:00", endTime: "17:00" }],
        "18:00",
      ),
    ).toBeNull();
  });
});
