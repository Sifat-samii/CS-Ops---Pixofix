import { describe, expect, it } from "vitest";

import {
  navigationForRole,
  postLoginPath,
  requiredRolesForPath,
  userCanAccessPath,
  type NavigationGroup,
} from "../../lib/auth/authorization";

function navigationLabels(groups: NavigationGroup[]): string[] {
  return groups.flatMap((group) =>
    group.items.flatMap((item) =>
      item.children?.map((child) => child.label) ?? [item.label],
    ),
  );
}

describe("role route matrix and navigation", () => {
  it("allows Admin assignment and denies it to CS Executives", () => {
    expect(userCanAccessPath("ADMIN", "/workspace/assignment")).toBe(true);
    expect(userCanAccessPath("CS_EXECUTIVE", "/workspace/assignment")).toBe(false);
    expect(requiredRolesForPath("/workspace/assignment")).toEqual(["ADMIN"]);
  });

  it("allows Executive assigned tasks and denies them to Admins", () => {
    expect(userCanAccessPath("CS_EXECUTIVE", "/workspace/assigned-task")).toBe(
      true,
    );
    expect(userCanAccessPath("ADMIN", "/workspace/assigned-task")).toBe(false);
  });

  it("denies unknown protected paths by default", () => {
    expect(userCanAccessPath("ADMIN", "/workspace/not-real")).toBe(false);
    expect(requiredRolesForPath("/workspace/not-real")).toEqual([]);
  });

  it("allows both roles on ticket detail paths", () => {
    expect(requiredRolesForPath("/workspace/tickets/abc")).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
  });

  it("allows both roles on SOP detail paths", () => {
    expect(requiredRolesForPath("/sop/procedure-id")).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
  });

  it("allows nested Roster and Leave paths for both roles and keeps Attendance Admin-only", () => {
    expect(requiredRolesForPath("/roster/history")).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
    expect(requiredRolesForPath("/leave/requests")).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
    expect(requiredRolesForPath("/leave/balances")).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
    expect(requiredRolesForPath("/roster/overtime")).toEqual(["ADMIN"]);
    expect(userCanAccessPath("ADMIN", "/leave/history")).toBe(false);
    expect(userCanAccessPath("CS_EXECUTIVE", "/leave/history")).toBe(false);
    expect(userCanAccessPath("CS_EXECUTIVE", "/leave/balances")).toBe(true);
    expect(userCanAccessPath("CS_EXECUTIVE", "/roster/overtime")).toBe(false);
    expect(userCanAccessPath("ADMIN", "/roster/overtime")).toBe(true);
    expect(userCanAccessPath("CS_EXECUTIVE", "/attendance/history")).toBe(false);
    expect(userCanAccessPath("ADMIN", "/attendance/history")).toBe(true);
  });

  it("allows both roles to browse Clients and keeps create Admin-only", () => {
    expect(requiredRolesForPath("/clients")).toEqual(["ADMIN", "CS_EXECUTIVE"]);
    expect(requiredRolesForPath("/clients/cliexample")).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
    expect(requiredRolesForPath("/clients/new")).toEqual(["ADMIN"]);
    expect(userCanAccessPath("CS_EXECUTIVE", "/clients")).toBe(true);
    expect(userCanAccessPath("CS_EXECUTIVE", "/clients/new")).toBe(false);
  });

  it("allows Admin nested Team paths and denies them to CS Executives", () => {
    expect(requiredRolesForPath("/team/profile/2061")).toEqual(["ADMIN"]);
    expect(userCanAccessPath("ADMIN", "/team/profile/2061")).toBe(true);
    expect(userCanAccessPath("CS_EXECUTIVE", "/team/profile/2061")).toBe(false);
    expect(userCanAccessPath("CS_EXECUTIVE", "/team/user-management")).toBe(
      false,
    );
  });

  it("enforces the complete protected route matrix", () => {
    const shared = [
      "/workspace/support-desk",
      "/workspace/messages",
      "/workspace/handover",
      "/workspace/tickets",
      "/workspace/files",
      "/roster",
      "/roster/current",
      "/roster/history",
      "/leave",
      "/leave/requests",
      "/leave/balances",
      "/sop",
      "/clients",
      "/notifications",
    ];
    const adminOnly = [
      "/workspace/assignment",
      "/team",
      "/team/profile",
      "/team/user-management",
      "/roster/overtime",
      "/attendance",
      "/attendance/history",
      "/analytics",
      "/admin/email-events",
      "/clients/new",
      "/notice",
    ];
    const executiveOnly = [
      "/workspace/assigned-task",
      "/profile",
    ];
    const disabled = ["/leave/history"];

    for (const pathname of shared) {
      expect(requiredRolesForPath(pathname)).toEqual(["ADMIN", "CS_EXECUTIVE"]);
    }
    for (const pathname of adminOnly) {
      expect(requiredRolesForPath(pathname)).toEqual(["ADMIN"]);
    }
    for (const pathname of executiveOnly) {
      expect(requiredRolesForPath(pathname)).toEqual(["CS_EXECUTIVE"]);
    }
    for (const pathname of disabled) {
      expect(requiredRolesForPath(pathname)).toEqual([]);
    }
  });

  it("builds the exact role-aware workspace navigation", () => {
    const adminLabels = navigationLabels(navigationForRole("ADMIN"));
    const executiveLabels = navigationLabels(navigationForRole("CS_EXECUTIVE"));

    expect(adminLabels).toEqual([
      "Support Desk",
      "Messages",
      "Handover",
      "Assignment",
      "Ticket Management",
      "Upload/Download",
      "Current Roster",
      "Roster History",
      "Overtime",
      "Review Requests",
      "Balance + Holidays",
      "Profile",
      "User Management",
      "Day board",
      "Attendance History",
      "Analytics",
      "Email ingest",
      "Clients",
      "Notifications",
      "Notice",
    ]);
    expect(executiveLabels).toEqual([
      "Support Desk",
      "Messages",
      "Handover",
      "Ticket Management",
      "Upload/Download",
      "Clients",
      "Current Roster",
      "Roster History",
      "My requests",
      "Balance + Holidays",
      "Notifications",
      "Profile",
    ]);
  });

  it("sends forced password changes to the change-password page after login", () => {
    expect(postLoginPath(true)).toBe("/change-password");
    expect(postLoginPath(false)).toBe("/workspace/support-desk");
  });
});
