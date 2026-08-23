import { describe, expect, it } from "vitest";

import { needsFirstResponse } from "../../lib/tickets/domain/first-response";

describe("needsFirstResponse", () => {
  it("is true for actionable tickets without first response", () => {
    expect(
      needsFirstResponse({ actionable: true, firstRespondedAt: null }),
    ).toBe(true);
  });

  it("is false after first response", () => {
    expect(
      needsFirstResponse({
        actionable: true,
        firstRespondedAt: new Date(),
      }),
    ).toBe(false);
  });

  it("is false for noise tickets", () => {
    expect(
      needsFirstResponse({ actionable: false, firstRespondedAt: null }),
    ).toBe(false);
  });
});
