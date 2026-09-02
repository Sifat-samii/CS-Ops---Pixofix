import { describe, expect, it } from "vitest";

import { toTicketRow } from "../../lib/tickets/server/presenters";

describe("toTicketRow", () => {
  const now = new Date("2026-08-23T11:00:00.000Z");
  const baseTicket = {
    id: "t1",
    number: "PXC-000001",
    subject: "Need help",
    customerEmail: "alex@example.com",
    status: "OPEN" as const,
    priority: "MEDIUM" as const,
    firstResponseDueAt: new Date("2026-08-23T14:00:00.000Z"),
    resolutionDueAt: new Date("2026-08-24T12:00:00.000Z"),
    firstRespondedAt: null,
    resolvedAt: null,
    slaPausedAt: null,
    slaPausedMs: 0,
    createdAt: new Date("2026-08-23T10:00:00.000Z"),
    updatedAt: new Date("2026-08-23T10:15:00.000Z"),
    customerName: "Alex Rivera",
    client: { id: "c1", internalName: "BG" },
    category: "COMMUNICATION" as const,
    projectReference: "PR-42",
    clientDueAt: null,
    clientDueLabel: "Friday",
    actionable: true,
    mailbox: { address: "support@pixofix.test" },
    _count: { messages: 3 },
    aiInsights: [{ summary: "Client asked for an invoice." }],
    messages: [{ sentAt: new Date("2026-08-23T11:00:00.000Z") }],
  };

  it("maps intelligent desk fields from extended ticket data", () => {
    const row = toTicketRow(baseTicket, {
      lastReadAt: new Date("2026-08-23T10:30:00.000Z"),
      now,
    });

    expect(row.aiSummary).toBe("Client asked for an invoice.");
    expect(row.messageCount).toBe(3);
    expect(row.unreadInbound).toBe(true);
    expect(row.needsFirstResponse).toBe(true);
    expect(row.slaState).toBe("healthy");
    expect(row.categoryLabel).toBe("General communication");
  });

  it("marks inbound as read when the cursor is newer", () => {
    const row = toTicketRow(baseTicket, {
      lastReadAt: new Date("2026-08-23T12:00:00.000Z"),
      now,
    });

    expect(row.unreadInbound).toBe(false);
  });

  it("emits requester and client identity for the dashboard", () => {
    const row = toTicketRow(baseTicket, { now });

    expect(row.customerName).toBe("Alex Rivera");
    expect(row.clientId).toBe("c1");
    expect(row.clientName).toBe("BG");
  });

  it("falls back to nulls when the ticket has no name or client", () => {
    const row = toTicketRow(
      { ...baseTicket, customerName: null, client: null },
      { now },
    );

    expect(row.customerName).toBeNull();
    expect(row.clientId).toBeNull();
    expect(row.clientName).toBeNull();
  });

  it("takes last activity from the newest inbound mail when it leads", () => {
    const row = toTicketRow(baseTicket, { now });

    expect(row.lastActivityAt.toISOString()).toBe("2026-08-23T11:00:00.000Z");
  });

  it("takes last activity from the ticket mutation when it leads", () => {
    const row = toTicketRow(
      {
        ...baseTicket,
        updatedAt: new Date("2026-08-23T13:00:00.000Z"),
      },
      { now },
    );

    expect(row.lastActivityAt.toISOString()).toBe("2026-08-23T13:00:00.000Z");
  });

  it("maps ticket followers onto the list row for canOpen", () => {
    const row = toTicketRow(
      {
        ...baseTicket,
        followers: [
          { user: { id: "u1", name: "Sam Rivera" } },
          { user: { id: "u2", name: "Jordan Lee" } },
        ],
      },
      { now },
    );

    expect(row.followers).toEqual([
      { id: "u1", name: "Sam Rivera" },
      { id: "u2", name: "Jordan Lee" },
    ]);
  });

  it("defaults followers to an empty list when none are loaded", () => {
    const row = toTicketRow(baseTicket, { now });

    expect(row.followers).toEqual([]);
  });
});
