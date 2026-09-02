import { describe, expect, it } from "vitest";

import {
  isAssignmentPath,
  isHandoverPath,
  isTicketDetailPath,
  isTicketViewsPath,
  pageTitleFromPath,
  resolveShellPageTitle,
  shellPageTitleDisplay,
} from "../../lib/shell/page-title";

describe("pageTitleFromPath", () => {
  it("maps Ticket Management and ticket detail from the path", () => {
    expect(pageTitleFromPath("/workspace/tickets")).toEqual({
      kicker: "Workspace",
      title: "Ticket Management",
    });
    expect(pageTitleFromPath("/workspace/tickets/tk_1")).toEqual({
      kicker: "Workspace",
      title: "Ticket",
    });
  });

  it("keeps leave and attendance history labels distinct", () => {
    expect(pageTitleFromPath("/leave/history")).toEqual({
      kicker: "Leave",
      title: "Leave History",
    });
    expect(pageTitleFromPath("/attendance/history")).toEqual({
      kicker: "Attendance",
      title: "Attendance Record",
    });
    expect(pageTitleFromPath("/attendance")).toEqual({
      kicker: "Attendance",
      title: "Day board",
    });
  });
});

describe("resolveShellPageTitle", () => {
  it("uses the registered title when it belongs to the current path", () => {
    expect(
      resolveShellPageTitle(
        {
          kicker: "Clients",
          pathname: "/clients/cl_1",
          title: "E2E Studio",
          titleId: "page-title",
        },
        "/clients/cl_1",
      ),
    ).toEqual({
      kicker: "Clients",
      title: "E2E Studio",
      titleId: "page-title",
    });
  });

  it("falls back to the path when nothing is registered for this page", () => {
    expect(
      resolveShellPageTitle(
        {
          kicker: "Workspace",
          pathname: "/workspace/tickets",
          title: "Ticket Management",
          titleId: "page-title",
        },
        "/workspace/tickets/tk_1",
      ),
    ).toEqual({
      kicker: "Workspace",
      title: "Ticket",
      titleId: "page-title",
    });
  });
});

describe("isTicketDetailPath", () => {
  it("is true only for a ticket workspace id route", () => {
    expect(isTicketDetailPath("/workspace/tickets/tk_1")).toBe(true);
    expect(isTicketDetailPath("/workspace/tickets")).toBe(false);
    expect(isTicketDetailPath("/workspace/support-desk")).toBe(false);
  });
});

describe("isTicketViewsPath", () => {
  it("is true only for the Ticket Views list route", () => {
    expect(isTicketViewsPath("/workspace/tickets")).toBe(true);
    expect(isTicketViewsPath("/workspace/tickets/")).toBe(true);
    expect(isTicketViewsPath("/workspace/tickets/tk_1")).toBe(false);
    expect(isTicketViewsPath("/workspace/support-desk")).toBe(false);
  });
});

describe("isAssignmentPath", () => {
  it("is true only for the Assignment board route", () => {
    expect(isAssignmentPath("/workspace/assignment")).toBe(true);
    expect(isAssignmentPath("/workspace/assignment/")).toBe(true);
    expect(isAssignmentPath("/workspace/tickets")).toBe(false);
    expect(isAssignmentPath("/workspace/support-desk")).toBe(false);
  });
});

describe("isHandoverPath", () => {
  it("is true only for the Handover workspace route", () => {
    expect(isHandoverPath("/workspace/handover")).toBe(true);
    expect(isHandoverPath("/workspace/handover/")).toBe(true);
    expect(isHandoverPath("/workspace/assignment")).toBe(false);
    expect(isHandoverPath("/workspace/support-desk")).toBe(false);
  });
});

describe("shellPageTitleDisplay", () => {
  it("hides a kicker that repeats the title", () => {
    expect(
      shellPageTitleDisplay({ kicker: "Clients", title: "Clients" }),
    ).toEqual({ title: "Clients" });
  });

  it("keeps a distinct kicker", () => {
    expect(
      shellPageTitleDisplay({
        kicker: "Workspace",
        title: "Ticket Management",
      }),
    ).toEqual({ kicker: "Workspace", title: "Ticket Management" });
  });
});
