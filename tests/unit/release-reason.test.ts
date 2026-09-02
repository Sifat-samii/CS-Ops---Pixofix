import { describe, expect, it } from "vitest";

import { parseReleaseReason } from "../../lib/tickets/domain/release-reason";

describe("parseReleaseReason", () => {
  it("trims a valid short sentence", () => {
    expect(parseReleaseReason("  Needs a specialist on the next shift.  ")).toBe(
      "Needs a specialist on the next shift.",
    );
  });

  it("rejects blank and too-short text", () => {
    expect(() => parseReleaseReason("")).toThrow(/short reason/i);
    expect(() => parseReleaseReason("   ")).toThrow(/short reason/i);
    expect(() => parseReleaseReason("too low")).toThrow(/short reason/i);
  });

  it("rejects text longer than 280 characters", () => {
    expect(() => parseReleaseReason("x".repeat(281))).toThrow(/280/i);
  });
});
