import { describe, expect, it } from "vitest";

import {
  interactionHistoryPreview,
  interactionHistoryTime,
} from "../../lib/tickets/domain/interaction-history";

const now = new Date("2026-08-31T10:00:00.000Z");

describe("interactionHistoryTime", () => {
  it("shows the office-clock time for a ticket created today", () => {
    expect(
      interactionHistoryTime(new Date("2026-08-31T05:17:00.000Z"), now),
    ).toBe("11:17");
  });

  it("prefixes yesterday's office-clock time", () => {
    expect(
      interactionHistoryTime(new Date("2026-08-30T05:17:00.000Z"), now),
    ).toBe("Yesterday 11:17");
  });

  it("shows day and month for an older ticket in the same year", () => {
    expect(
      interactionHistoryTime(new Date("2026-08-12T05:17:00.000Z"), now),
    ).toBe("12 Aug 11:17");
  });

  it("includes the year for a ticket from a previous year", () => {
    expect(
      interactionHistoryTime(new Date("2025-12-01T05:17:00.000Z"), now),
    ).toBe("1 Dec 2025");
  });
});

describe("interactionHistoryPreview", () => {
  it("returns the visible inbound body", () => {
    expect(interactionHistoryPreview("The printer is offline.")).toBe(
      "The printer is offline.",
    );
  });

  it("strips quoted history before truncating", () => {
    const body = `Thanks.\n\n-----Original Message-----\nFrom: Ada`;
    expect(interactionHistoryPreview(body)).toBe("Thanks.");
  });

  it("truncates long bodies to 180 characters with an ellipsis", () => {
    const body = "A".repeat(200);
    const preview = interactionHistoryPreview(body);
    expect(preview).toHaveLength(181);
    expect(preview.endsWith("…")).toBe(true);
    expect(preview.slice(0, 180)).toBe("A".repeat(180));
  });

  it("returns an empty string for blank body", () => {
    expect(interactionHistoryPreview("   ")).toBe("");
  });
});
