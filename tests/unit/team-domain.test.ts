import { describe, expect, it } from "vitest";

import {
  assertCanChangeRole,
  assertCanChangeStatus,
  assertCanResetPassword,
  matchesDeactivateConfirmation,
} from "../../lib/team/domain/account-guards";
import {
  composePersonName,
  normalizeOptionalEmail,
  normalizeOptionalPhone,
  normalizeOptionalProfileText,
  parseJoiningDateInput,
  splitPersonName,
  TEAM_ERRORS,
} from "../../lib/team/domain/contact";
import { normalizeEmployeeId } from "../../lib/auth/validation";

describe("team contact normalization", () => {
  it("stores blank email and phone as null and lowercases email", () => {
    expect(normalizeOptionalEmail("  ")).toBeNull();
    expect(normalizeOptionalEmail("")).toBeNull();
    expect(normalizeOptionalEmail("  Alex@Pixofix.com ")).toBe(
      "alex@pixofix.com",
    );
    expect(normalizeOptionalPhone("  ")).toBeNull();
    expect(normalizeOptionalPhone("+880 1711-000111")).toBe("+880 1711-000111");
  });

  it("rejects invalid email and oversized phone", () => {
    expect(() => normalizeOptionalEmail("not-an-email")).toThrow(/email/i);
    expect(() => normalizeOptionalPhone("1".repeat(33))).toThrow(/phone/i);
  });

  it("parses optional joining dates as UTC dates", () => {
    expect(parseJoiningDateInput("")).toBeNull();
    expect(parseJoiningDateInput("  ")).toBeNull();
    expect(parseJoiningDateInput("2026-04-18")).toEqual(
      new Date(Date.UTC(2026, 3, 18)),
    );
    expect(() => parseJoiningDateInput("18-Apr-26")).toThrow(/joining date/i);
  });

  it("splits and composes a person name for the Figma profile fields", () => {
    expect(splitPersonName("Sifat Sami")).toEqual({
      firstName: "Sifat",
      lastName: "Sami",
    });
    expect(splitPersonName("Sifat")).toEqual({
      firstName: "Sifat",
      lastName: "",
    });
    expect(composePersonName("Sifat", "Sami")).toBe("Sifat Sami");
    expect(composePersonName("Sifat", "  ")).toBe("Sifat");
    expect(() => composePersonName("  ", "Sami")).toThrow(TEAM_ERRORS.INVALID_NAME);
  });

  it("stores blank profile extras as null and rejects oversized text", () => {
    expect(normalizeOptionalProfileText("  ")).toBeNull();
    expect(normalizeOptionalProfileText("Customer Operations")).toBe(
      "Customer Operations",
    );
    expect(() => normalizeOptionalProfileText("x".repeat(129))).toThrow(
      TEAM_ERRORS.INVALID_PROFILE_TEXT,
    );
  });
});

describe("team account guards", () => {
  const actor = "admin-1";
  const admin = {
    id: "admin-1",
    role: "ADMIN" as const,
    accountStatus: "ACTIVE" as const,
    hasCredential: true,
  };
  const otherAdmin = {
    id: "admin-2",
    role: "ADMIN" as const,
    accountStatus: "ACTIVE" as const,
    hasCredential: true,
  };
  const executive = {
    id: "exec-1",
    role: "CS_EXECUTIVE" as const,
    accountStatus: "ACTIVE" as const,
    hasCredential: true,
  };

  it("blocks self role, disable, and password reset", () => {
    expect(() =>
      assertCanChangeRole({
        actorId: actor,
        target: admin,
        nextRole: "CS_EXECUTIVE",
        activeAdminCount: 2,
      }),
    ).toThrow(TEAM_ERRORS.SELF_TARGET);
    expect(() =>
      assertCanChangeStatus({
        actorId: actor,
        target: admin,
        nextStatus: "DISABLED",
      }),
    ).toThrow(TEAM_ERRORS.SELF_TARGET);
    expect(() =>
      assertCanResetPassword({ actorId: actor, targetId: admin.id }),
    ).toThrow(TEAM_ERRORS.SELF_TARGET);
  });

  it("blocks disabling or demoting the last active Admin", () => {
    expect(() =>
      assertCanChangeStatus({
        actorId: actor,
        target: otherAdmin,
        nextStatus: "DISABLED",
        activeAdminCount: 1,
      }),
    ).toThrow(TEAM_ERRORS.LAST_ADMIN);
    expect(() =>
      assertCanChangeRole({
        actorId: actor,
        target: otherAdmin,
        nextRole: "CS_EXECUTIVE",
        activeAdminCount: 1,
      }),
    ).toThrow(TEAM_ERRORS.LAST_ADMIN);
  });

  it("allows demoting or disabling another Admin when one remains", () => {
    expect(() =>
      assertCanChangeRole({
        actorId: actor,
        target: otherAdmin,
        nextRole: "CS_EXECUTIVE",
        activeAdminCount: 2,
      }),
    ).not.toThrow();
    expect(() =>
      assertCanChangeStatus({
        actorId: actor,
        target: otherAdmin,
        nextStatus: "DISABLED",
        activeAdminCount: 2,
      }),
    ).not.toThrow();
  });

  it("rejects enabling an account that has no password", () => {
    expect(() =>
      assertCanChangeStatus({
        actorId: actor,
        target: {
          ...executive,
          accountStatus: "DISABLED",
          hasCredential: false,
        },
        nextStatus: "ACTIVE",
      }),
    ).toThrow(TEAM_ERRORS.ENABLE_WITHOUT_PASSWORD);
  });

  it("allows deactivating a pending account that has not signed in yet", () => {
    expect(() =>
      assertCanChangeStatus({
        actorId: actor,
        target: {
          ...executive,
          accountStatus: "PENDING_ACTIVATION",
          hasCredential: false,
        },
        nextStatus: "DISABLED",
      }),
    ).not.toThrow();
  });

  it("requires the exact Deactivate confirmation text", () => {
    expect(matchesDeactivateConfirmation("Deactivate")).toBe(true);
    expect(matchesDeactivateConfirmation("deactivate")).toBe(false);
    expect(matchesDeactivateConfirmation(" Deactivate")).toBe(false);
  });

  it("keeps employee IDs as digits-only login identifiers", () => {
    expect(normalizeEmployeeId(" 1348 ")).toBe("1348");
  });
});
