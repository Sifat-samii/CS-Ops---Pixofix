import { describe, expect, it } from "vitest";

import { actionErrorMessage } from "../../lib/actions/errors";
import { AuthorizationError } from "../../lib/auth/guards";
import { ASSIGNMENT_ERRORS } from "../../lib/tickets/domain/assignment";

describe("actionErrorMessage", () => {
  it("passes a plain-language domain message through to the UI", () => {
    expect(actionErrorMessage(new Error(ASSIGNMENT_ERRORS.NOT_ASSIGNED))).toBe(
      "This ticket is already in the queue",
    );
    expect(actionErrorMessage(new Error(ASSIGNMENT_ERRORS.ALREADY_ASSIGNED))).toBe(
      "This ticket is already assigned",
    );
  });

  it("masks infrastructure wording", () => {
    for (const message of [
      "Prisma client failed",
      "could not reach the database",
      "invalid credential supplied",
      "fetch https://internal.example.com failed",
    ]) {
      expect(actionErrorMessage(new Error(message))).toBe(
        "The request could not be completed.",
      );
    }
  });

  it("masks screaming-case identifiers without masking ordinary words", () => {
    expect(actionErrorMessage(new Error("APP_DATABASE_URL is required"))).toBe(
      "The request could not be completed.",
    );
    expect(actionErrorMessage(new Error("Cannot move from NEW to CLOSED."))).toBe(
      "The request could not be completed.",
    );
    expect(
      actionErrorMessage(new Error("Cannot move from new to closed.")),
    ).toBe("Cannot move from new to closed.");
  });

  it("uses the caller fallback for blank and non-error values", () => {
    expect(actionErrorMessage(new Error("   "), "No good.")).toBe("No good.");
    expect(actionErrorMessage("boom", "No good.")).toBe("No good.");
  });

  it("reports an authorization failure without leaking the rule", () => {
    expect(actionErrorMessage(new AuthorizationError("FORBIDDEN"))).toBe(
      "Your session cannot perform this request.",
    );
  });
});
