import { describe, expect, it } from "vitest";

import {
  displayAccountStatus,
  displayActiveSessions,
  displayContact,
  displayJoinedLabel,
  displayJoiningDate,
  displayLastActive,
  displayPasswordChanged,
  displayUnavailableMetric,
  permissionsForRole,
  personInitials,
} from "../../lib/team/server/presenters";

describe("team profile presenters", () => {
  it("labels missing optional profile values without inventing data", () => {
    expect(displayContact(null)).toBe("Not set");
    expect(displayContact("  ")).toBe("Not set");
    expect(displayContact("Dhaka")).toBe("Dhaka");
    expect(displayJoiningDate(null)).toBe("Not set");
    expect(displayJoinedLabel(null)).toBe("Not set");
    expect(displayUnavailableMetric()).toBe("Not available yet");
  });

  it("formats a joining date for the contact card", () => {
    expect(displayJoinedLabel(new Date("2026-04-18T00:00:00.000Z"))).toBe(
      "Joined April 2026",
    );
  });

  it("derives initials and role permissions without storing extra access", () => {
    expect(personInitials("E2E Executive")).toBe("EE");
    expect(permissionsForRole("ADMIN")).toContain("User Management");
    expect(permissionsForRole("CS_EXECUTIVE")).not.toContain("User Management");
  });

  it("formats user-management session and password labels", () => {
    expect(displayActiveSessions(0)).toBe("0 sessions");
    expect(displayActiveSessions(1)).toBe("1 session");
    expect(displayActiveSessions(2)).toBe("2 sessions");
    expect(displayLastActive(null)).toBe("");
    expect(displayLastActive(new Date("2026-08-17T06:04:00.000Z"))).toBe(
      "17 Aug 2026, 06:04 UTC",
    );
    expect(displayPasswordChanged(null)).toBe("Never changed");
    expect(
      displayPasswordChanged(new Date("2026-07-18T06:04:00.000Z"), new Date("2026-08-17T06:04:00.000Z")),
    ).toBe("Last changed 30 days ago");
  });

  it("labels a disabled account as Deactivated", () => {
    expect(displayAccountStatus("DISABLED")).toBe("Deactivated");
    expect(displayAccountStatus("ACTIVE")).toBe("Active");
  });
});
