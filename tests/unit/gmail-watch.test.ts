import { describe, expect, it } from "vitest";

import {
  isInvalidHistoryError,
  nextCursorAfterWatch,
  watchRenewalDue,
} from "../../lib/gmail/watch";

describe("Gmail watch and history helpers", () => {
  it("treats HTTP 404 and expired-history 400 as an invalid history cursor", () => {
    expect(isInvalidHistoryError({ code: 404 })).toBe(true);
    expect(isInvalidHistoryError({ response: { status: 404 } })).toBe(true);
    expect(
      isInvalidHistoryError({
        code: 400,
        message: "Start history id is too old",
      }),
    ).toBe(true);
    expect(isInvalidHistoryError({ code: 400, message: "Bad Request" })).toBe(
      false,
    );
    expect(isInvalidHistoryError({ code: 403 })).toBe(false);
    expect(isInvalidHistoryError("nope")).toBe(false);
  });

  it("renews watch when expiry is missing or within 24 hours", () => {
    const now = new Date("2026-08-22T00:00:00.000Z");
    expect(watchRenewalDue(null, now)).toBe(true);
    expect(
      watchRenewalDue(new Date("2026-08-22T20:00:00.000Z"), now),
    ).toBe(true);
    expect(
      watchRenewalDue(new Date("2026-08-24T00:00:00.000Z"), now),
    ).toBe(false);
  });

  it("keeps an existing historyId when renewing watch", () => {
    const watch = {
      historyId: "999",
      expiration: new Date("2026-08-29T00:00:00.000Z"),
    };
    expect(
      nextCursorAfterWatch({ existingHistoryId: "100", watch }),
    ).toEqual({
      historyId: "100",
      watchExpiry: watch.expiration,
    });
    expect(
      nextCursorAfterWatch({ existingHistoryId: null, watch }),
    ).toEqual({
      historyId: "999",
      watchExpiry: watch.expiration,
    });
  });
});
