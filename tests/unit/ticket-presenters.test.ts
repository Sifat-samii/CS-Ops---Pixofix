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
});
