import { describe, expect, it } from "vitest";

import {
  TICKET_VIEW_SORTS,
  parseTicketViewSort,
  sortOrderBy,
} from "../../lib/tickets/domain/views";

describe("ticket view sort contracts", () => {
  it("exposes the supported sort values", () => {
    expect(TICKET_VIEW_SORTS).toEqual([
      "NEWEST",
      "OLDEST",
      "LAST_ACTIVITY",
      "FIRST_RESPONSE_DUE",
      "PRIORITY_HIGH",
    ]);
  });

  it("defaults to NEWEST when sort is missing", () => {
    expect(parseTicketViewSort(undefined)).toBe("NEWEST");
  });

  it("rejects unknown sort values", () => {
    expect(() => parseTicketViewSort("RANDOM")).toThrow(
      "Choose a valid ticket view sort.",
    );
  });

  it("returns deterministic newest ordering", () => {
    expect(sortOrderBy("NEWEST")).toEqual([
      { createdAt: "desc" },
      { id: "desc" },
    ]);
  });

  it("returns deterministic oldest ordering", () => {
    expect(sortOrderBy("OLDEST")).toEqual([
      { createdAt: "asc" },
      { id: "asc" },
    ]);
  });
});
