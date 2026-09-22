import { describe, expect, it } from "vitest";

import {
  isMailboxAuthError,
  safeErrorCategory,
} from "../../lib/gmail/errors";

describe("Gmail error categories", () => {
  it("maps invalid_grant to InvalidGrant", () => {
    expect(safeErrorCategory(new Error("invalid_grant"))).toBe("InvalidGrant");
    expect(
      safeErrorCategory({
        message: "Token refresh failed",
        response: { data: { error: "invalid_grant" } },
      }),
    ).toBe("InvalidGrant");
    expect(isMailboxAuthError(new Error("invalid_grant"))).toBe(true);
  });

  it("keeps named errors and HTTP status", () => {
    const named = new Error("boom");
    named.name = "GmailSyncBatchError";
    expect(safeErrorCategory(named)).toBe("GmailSyncBatchError");
    expect(safeErrorCategory({ code: 403 })).toBe("GmailHttp403");
    expect(safeErrorCategory({ code: 401 })).toBe("GmailHttp401");
    expect(safeErrorCategory(new Error("nope"))).toBe("UnknownError");
  });
});
