import { describe, expect, it } from "vitest";

import {
  DESK_GROUPS,
  groupTicketsByDeskStatus,
} from "../../lib/tickets/domain/desk-groups";
import type { TicketStatus } from "../../lib/tickets/domain/status";

function row(id: string, status: TicketStatus) {
  return { id, status };
}

describe("groupTicketsByDeskStatus", () => {
  it("keeps New and Open in separate triage groups", () => {
    const groups = groupTicketsByDeskStatus([
      row("a", "NEW"),
      row("b", "OPEN"),
    ]);

    expect(groups.map((group) => group.key)).toEqual(["new", "open"]);
    expect(groups[0]?.rows.map((entry) => entry.id)).toEqual(["a"]);
    expect(groups[1]?.rows.map((entry) => entry.id)).toEqual(["b"]);
  });

  it("keeps Resolved and Closed in the solved group", () => {
    const groups = groupTicketsByDeskStatus([
      row("a", "RESOLVED"),
      row("b", "CLOSED"),
    ]);

    expect(groups.map((group) => group.key)).toEqual(["solved"]);
    expect(groups[0]?.rows).toHaveLength(2);
  });

  it("drops empty groups and preserves the declared order", () => {
    const groups = groupTicketsByDeskStatus([
      row("a", "ON_HOLD"),
      row("b", "NEW"),
      row("c", "PENDING_CUSTOMER"),
    ]);

    expect(groups.map((group) => group.key)).toEqual([
      "new",
      "pending",
      "on-hold",
    ]);
  });

  it("returns nothing for an empty page", () => {
    expect(groupTicketsByDeskStatus([])).toEqual([]);
  });

  it("covers every ticket status exactly once", () => {
    const statuses: TicketStatus[] = [
      "NEW",
      "OPEN",
      "PENDING_CUSTOMER",
      "ON_HOLD",
      "RESOLVED",
      "CLOSED",
    ];
    const grouped = DESK_GROUPS.flatMap((group) => group.statuses);

    expect([...grouped].sort()).toEqual([...statuses].sort());
  });
});
