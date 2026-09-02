import { describe, expect, it } from "vitest";

import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import {
  incomingShiftId,
  previousShiftId,
} from "../../lib/handover/domain/incoming-shift";

const OVERLAPPING_SHIFTS = [
  { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
  { id: "early-evening", startTime: "13:00", endTime: "21:00" },
  { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
  { id: "late-evening", startTime: "17:00", endTime: "01:00" },
  { id: "shift-night", startTime: "23:00", endTime: "07:00" },
];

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

  it("skips still-running extras and hands over to Night", () => {
    expect(
      incomingShiftId(OVERLAPPING_SHIFTS, "18:00"),
    ).toBe("shift-night");
  });

  it("hands over to the extra Early Evening window during Morning", () => {
    expect(incomingShiftId(OVERLAPPING_SHIFTS, "10:00")).toBe("early-evening");
  });
});

describe("previousShiftId", () => {
  it("keeps Night previous through the end of Morning", () => {
    expect(previousShiftId([...BASE_SHIFTS], "14:59")).toBe("shift-night");
  });

  it("switches to Morning previous when Evening starts", () => {
    expect(previousShiftId([...BASE_SHIFTS], "15:00")).toBe("shift-morning");
  });

  it("switches to Evening previous when Night starts", () => {
    expect(previousShiftId([...BASE_SHIFTS], "23:00")).toBe("shift-evening");
  });

  it("returns null when no shift is running", () => {
    expect(
      previousShiftId(
        [{ id: "day", startTime: "09:00", endTime: "17:00" }],
        "18:00",
      ),
    ).toBeNull();
  });

  it("skips still-running extras and keeps Morning previous", () => {
    expect(previousShiftId(OVERLAPPING_SHIFTS, "18:00")).toBe("shift-morning");
  });
});
