import { describe, expect, it } from "vitest";

import { formatTicketNumber, planMailboxTicketSerials, ticketNumberLabel } from "../../lib/tickets/domain/ticket-number";

describe("ticket numbers", () => {
  it("renders support mail as an unpadded S serial", () => {
    expect(formatTicketNumber(1, "CLIENT")).toBe("S-1");
    expect(formatTicketNumber(42, "CLIENT")).toBe("S-42");
    expect(formatTicketNumber(1842, "CLIENT")).toBe("S-1842");
  });

  it("renders cs.datadesh and other portal mail as an unpadded D serial", () => {
    expect(formatTicketNumber(1, "PORTAL")).toBe("D-1");
    expect(formatTicketNumber(42, "PORTAL")).toBe("D-42");
    expect(formatTicketNumber(1842, "PORTAL")).toBe("D-1842");
  });

  it("rejects non-positive sequences", () => {
    expect(() => formatTicketNumber(0, "CLIENT")).toThrow(/positive integer/);
    expect(() => formatTicketNumber(1.5, "PORTAL")).toThrow(/positive integer/);
  });

  it("prefixes a hash so ticket IDs read as identifiers in the UI", () => {
    expect(ticketNumberLabel("S-1")).toBe("#S-1");
    expect(ticketNumberLabel("D-6")).toBe("#D-6");
    expect(ticketNumberLabel("#S-12")).toBe("#S-12");
  });

  it("replans every ticket onto independent S and D counters by mailbox", () => {
    const planned = planMailboxTicketSerials([
      {
        id: "later-support",
        createdAt: new Date("2026-08-16T02:00:00.000Z"),
        mailboxAddress: "support@pixofix.test",
      },
      {
        id: "first-support",
        createdAt: new Date("2026-08-16T00:00:00.000Z"),
        mailboxAddress: "support@pixofix.com",
      },
      {
        id: "first-portal",
        createdAt: new Date("2026-08-16T01:00:00.000Z"),
        mailboxAddress: "cs.datadesh@gmail.com",
      },
      {
        id: "second-portal",
        createdAt: new Date("2026-08-16T03:00:00.000Z"),
        mailboxAddress: "orderdata@pixofix.test",
      },
    ]);

    expect(planned).toEqual([
      {
        id: "later-support",
        number: "S-2",
        workstream: "CLIENT_SUPPORT",
      },
      {
        id: "first-support",
        number: "S-1",
        workstream: "CLIENT_SUPPORT",
      },
      {
        id: "first-portal",
        number: "D-1",
        workstream: "ORDER_DESK",
      },
      {
        id: "second-portal",
        number: "D-2",
        workstream: "ORDER_DESK",
      },
    ]);
  });
});
