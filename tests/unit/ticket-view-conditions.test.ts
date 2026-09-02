import { describe, expect, it } from "vitest";

import {
  SYSTEM_TICKET_VIEWS,
  conditionsToFilter,
  isReservedTicketViewSlug,
  orderedSystemViewsForRole,
  parsePersistedTicketViewConditions,
  parseTicketViewConditions,
  systemViewConditionsForRole,
} from "../../lib/tickets/domain/views";

describe("parseTicketViewConditions", () => {
  it("rejects unknown keys", () => {
    expect(() =>
      parseTicketViewConditions({
        statuses: ["OPEN"],
        futureToggle: true,
      }),
    ).toThrow();
  });

  it("accepts an optional workstream and rejects an invalid one", () => {
    expect(
      parseTicketViewConditions({
        statuses: ["OPEN"],
        workstream: "ORDER_DESK",
      }),
    ).toMatchObject({ workstream: "ORDER_DESK" });
    expect(() =>
      parseTicketViewConditions({
        statuses: ["OPEN"],
        workstream: "NOISE",
      }),
    ).toThrow();
  });

  it("rejects explicit non-live statuses when first response is required", () => {
    expect(() =>
      parseTicketViewConditions({
        needsFirstResponse: true,
        statuses: ["RESOLVED", "CLOSED"],
      }),
    ).toThrow("Use valid ticket view conditions.");
  });

  it("accepts explicit statuses when at least one live status is present", () => {
    expect(
      parseTicketViewConditions({
        needsFirstResponse: true,
        statuses: ["RESOLVED", "OPEN"],
      }),
    ).toEqual({
      assignmentScope: "ALL",
      work: "WORK_ONLY",
      needsFirstResponse: true,
      statuses: ["RESOLVED", "OPEN"],
    });
  });

  it("rejects first-response with noise-only work scope", () => {
    expect(() =>
      parseTicketViewConditions({
        needsFirstResponse: true,
        work: "NOISE_ONLY",
      }),
    ).toThrow("Use valid ticket view conditions.");
  });
});

describe("conditionsToFilter", () => {
  const now = new Date("2026-08-29T12:00:00.000Z");

  it("reads persisted conditions while stripping unknown future keys", () => {
    const parsed = parsePersistedTicketViewConditions({
      statuses: ["OPEN"],
      futureToggle: true,
      anotherFutureConfig: { enabled: true },
    });
    expect(parsed).toEqual({
      assignmentScope: "ALL",
      work: "WORK_ONLY",
      needsFirstResponse: false,
      statuses: ["OPEN"],
    });

    expect(
      conditionsToFilter(
        {
          statuses: ["OPEN"],
          futureToggle: true,
        },
        { now },
      ),
    ).toMatchObject({
      statusIn: ["OPEN"],
    });
    expect(
      conditionsToFilter(
        {
          statuses: ["OPEN"],
          futureToggle: true,
        },
        { now },
      ).workstream,
    ).toBeUndefined();
  });

  it("builds needs-first-response with actionable live statuses", () => {
    expect(conditionsToFilter({ needsFirstResponse: true }, { now })).toMatchObject(
      {
        actionable: true,
        firstRespondedAtNull: true,
        statusIn: [
          "NEW",
          "OPEN",
          "PENDING_CUSTOMER",
          "ON_HOLD",
        ],
      },
    );
  });

  it("supports both work and noise without forcing actionable", () => {
    const filter = conditionsToFilter(
      { work: "BOTH", statuses: ["OPEN"] },
      { now },
    );
    expect(filter).toMatchObject({
      includeNoise: true,
      statusIn: ["OPEN"],
    });
    expect("actionable" in filter).toBe(false);
  });

  it("supports noise-only filtering", () => {
    expect(conditionsToFilter({ work: "NOISE_ONLY" }, { now })).toMatchObject({
      actionable: false,
    });
    expect(conditionsToFilter({ work: "NOISE_ONLY" }, { now }).workstream).toBeUndefined();
  });

  it("pins workstream only when the view names one", () => {
    expect(
      conditionsToFilter({ workstream: "CLIENT_SUPPORT" }, { now }).workstream,
    ).toBe("CLIENT_SUPPORT");
    expect(
      conditionsToFilter({ workstream: "ORDER_DESK" }, { now }).workstream,
    ).toBe("ORDER_DESK");
  });

  it("maps created-within-hours and first-ticket client days onto rolling clocks", () => {
    expect(
      conditionsToFilter({ createdWithinHours: 12 }, { now }),
    ).toMatchObject({
      createdAtGte: new Date("2026-08-29T00:00:00.000Z"),
    });
    expect(
      conditionsToFilter({ firstTicketClientDays: 30 }, { now }),
    ).toMatchObject({
      firstTicketClientSince: new Date("2026-07-30T12:00:00.000Z"),
    });
  });

  it("maps released-unassigned", () => {
    expect(
      conditionsToFilter({ releasedUnassigned: true }, { now }),
    ).toMatchObject({
      releasedUnassigned: true,
    });
  });

  it("rejects invalid persisted noise-only first-response combinations", () => {
    expect(() =>
      conditionsToFilter(
        {
          needsFirstResponse: true,
          work: "NOISE_ONLY",
        },
        { now },
      ),
    ).toThrow("Use valid ticket view conditions.");
  });
});

describe("system ticket views", () => {
  it("keeps team-wide all-open and unassigned admin-only", () => {
    const allOpen = SYSTEM_TICKET_VIEWS.find((view) => view.slug === "all-open");
    const unassigned = SYSTEM_TICKET_VIEWS.find(
      (view) => view.slug === "unassigned",
    );

    expect(allOpen?.adminOnly).toBe(true);
    expect(unassigned?.adminOnly).toBe(true);
  });

  it("keeps executive-facing views assignment-scoped for executives", () => {
    const assignedViews = SYSTEM_TICKET_VIEWS.filter(
      (view) =>
        view.visibleTo.includes("CS_EXECUTIVE") && view.slug !== "following",
    );
    expect(assignedViews.length).toBeGreaterThan(0);
    for (const view of assignedViews) {
      expect(
        systemViewConditionsForRole(view, "CS_EXECUTIVE").assignmentScope,
      ).toBe("ME");
    }
  });

  it("exposes a Following view that executives can use without duplicating All open", () => {
    const following = SYSTEM_TICKET_VIEWS.find((view) => view.slug === "following");
    expect(following).toMatchObject({
      name: "Following",
      adminOnly: false,
      visibleTo: ["CS_EXECUTIVE"],
      conditions: {
        assignmentScope: "FOLLOWING",
        work: "WORK_ONLY",
      },
    });
    expect(following?.visibleTo.includes("ADMIN")).toBe(false);
  });

  it("accepts FOLLOWING as an assignment scope", () => {
    expect(
      parseTicketViewConditions({
        assignmentScope: "FOLLOWING",
        work: "WORK_ONLY",
      }),
    ).toMatchObject({ assignmentScope: "FOLLOWING" });
  });

  it("treats system slugs as reserved", () => {
    expect(isReservedTicketViewSlug("all-open")).toBe(true);
    expect(isReservedTicketViewSlug("my-open")).toBe(true);
    expect(isReservedTicketViewSlug("following")).toBe(true);
    expect(isReservedTicketViewSlug("new-clients")).toBe(true);
    expect(isReservedTicketViewSlug("new-tickets")).toBe(true);
    expect(isReservedTicketViewSlug("resolved")).toBe(true);
    expect(isReservedTicketViewSlug("released")).toBe(true);
    expect(isReservedTicketViewSlug("my-resolved")).toBe(true);
    expect(isReservedTicketViewSlug("noise-emails")).toBe(true);
    expect(isReservedTicketViewSlug("client-mail")).toBe(true);
    expect(isReservedTicketViewSlug("portal-mail")).toBe(true);
    expect(isReservedTicketViewSlug("custom-view")).toBe(false);
  });

  it("orders Admin and executive Ticket Views and keeps Noise off the Ticket group", () => {
    expect(
      orderedSystemViewsForRole("ADMIN", "TICKET").map((view) => view.slug),
    ).toEqual([
      "all-open",
      "unassigned",
      "client-mail",
      "portal-mail",
      "new-clients",
      "resolved",
      "released",
      "my-open",
      "my-pending",
      "my-resolved",
    ]);
    expect(
      orderedSystemViewsForRole("CS_EXECUTIVE", "TICKET").map((view) => view.slug),
    ).toEqual([
      "my-open",
      "my-pending",
      "following",
      "new-clients",
      "my-resolved",
    ]);
    expect(
      orderedSystemViewsForRole("ADMIN", "NOISE").map((view) => view.slug),
    ).toEqual(["noise-emails"]);
    expect(orderedSystemViewsForRole("CS_EXECUTIVE", "NOISE")).toEqual([]);
  });

  it("defines New Clients, Resolved, Released, My Resolved, and Noise emails", () => {
    const bySlug = new Map(
      SYSTEM_TICKET_VIEWS.map((view) => [view.slug, view] as const),
    );

    expect(
      SYSTEM_TICKET_VIEWS.some((view) => (view.slug as string) === "new-tickets"),
    ).toBe(false);
    expect(bySlug.get("new-clients")).toMatchObject({
      name: "New Clients",
      railGroup: "TICKET",
      visibleTo: ["ADMIN", "CS_EXECUTIVE"],
      conditions: {
        firstTicketClientDays: 30,
        assignmentScope: "ALL",
        work: "WORK_ONLY",
      },
    });
    expect(bySlug.get("resolved")).toMatchObject({
      name: "Resolved",
      adminOnly: true,
      visibleTo: ["ADMIN"],
      conditions: {
        statuses: ["RESOLVED", "CLOSED"],
        assignmentScope: "ALL",
        work: "WORK_ONLY",
      },
    });
    expect(bySlug.get("released")).toMatchObject({
      name: "Released",
      adminOnly: true,
      visibleTo: ["ADMIN"],
      conditions: {
        assignmentScope: "UNASSIGNED",
        releasedUnassigned: true,
        work: "WORK_ONLY",
      },
    });
    expect(bySlug.get("my-resolved")).toMatchObject({
      name: "My Resolved",
      visibleTo: ["ADMIN", "CS_EXECUTIVE"],
      conditions: {
        statuses: ["RESOLVED", "CLOSED"],
        assignmentScope: "ME",
        work: "WORK_ONLY",
      },
    });
    expect(bySlug.get("client-mail")).toMatchObject({
      name: "Client mail",
      adminOnly: true,
      railGroup: "TICKET",
      visibleTo: ["ADMIN"],
      conditions: {
        statuses: ["NEW", "OPEN", "PENDING_CUSTOMER", "ON_HOLD"],
        assignmentScope: "ALL",
        work: "WORK_ONLY",
        workstream: "CLIENT_SUPPORT",
      },
    });
    expect(bySlug.get("portal-mail")).toMatchObject({
      name: "Portal mail",
      adminOnly: true,
      railGroup: "TICKET",
      visibleTo: ["ADMIN"],
      conditions: {
        statuses: ["NEW", "OPEN", "PENDING_CUSTOMER", "ON_HOLD"],
        assignmentScope: "ALL",
        work: "WORK_ONLY",
        workstream: "ORDER_DESK",
      },
    });
    expect(bySlug.get("noise-emails")).toMatchObject({
      name: "Noise emails",
      adminOnly: true,
      railGroup: "NOISE",
      visibleTo: ["ADMIN"],
      conditions: {
        assignmentScope: "ALL",
        work: "NOISE_ONLY",
      },
    });
  });
});
