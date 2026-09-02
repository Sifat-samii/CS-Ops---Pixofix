import { describe, expect, it } from "vitest";

import {
  AUTO_CLOSE_RESOLVED_AFTER_MS,
  followUpTicketData,
  isDueForAutoClose,
  shouldCreateFollowUp,
} from "../../lib/tickets/domain/follow-up";

describe("ticket follow-up rules", () => {
  it("creates a follow-up only for actionable mail on a closed ticket", () => {
    expect(shouldCreateFollowUp("CLOSED", true)).toBe(true);
    expect(shouldCreateFollowUp("CLOSED", false)).toBe(false);
    expect(shouldCreateFollowUp("RESOLVED", true)).toBe(false);
    expect(shouldCreateFollowUp("OPEN", true)).toBe(false);
  });

  it("copies thread identity and customer fields onto the follow-up", () => {
    const copied = followUpTicketData({
      id: "parent-1",
      mailboxId: "mb-1",
      gmailThreadId: "th-1",
      subject: "Printer issue",
      customerEmail: "ada@example.com",
      customerName: "Ada",
      clientId: "client-1",
      tags: ["gift_cards"],
      category: "REVISION",
      intakeChannel: "EMAIL",
      projectReference: "30554",
      priority: "HIGH",
      workstream: "CLIENT_SUPPORT",
      actionable: false,
    });

    expect(copied.followUpOfId).toBe("parent-1");
    expect(copied.gmailThreadId).toBe("th-1");
    expect(copied.mailboxId).toBe("mb-1");
    expect(copied.customerEmail).toBe("ada@example.com");
    expect(copied.tags).toEqual(["gift_cards"]);
    expect(copied).not.toHaveProperty("id");
    expect(copied).not.toHaveProperty("number");
    expect(copied).not.toHaveProperty("status");
  });

  it("lets ingest override actionable and subject from the new message", () => {
    const copied = followUpTicketData(
      {
        id: "parent-1",
        mailboxId: "mb-1",
        gmailThreadId: "th-1",
        subject: "OOO",
        customerEmail: "ada@example.com",
        customerName: null,
        clientId: null,
        tags: [],
        category: "OOO_BOUNCE",
        intakeChannel: "EMAIL",
        projectReference: null,
        priority: "MEDIUM",
        workstream: "CLIENT_SUPPORT",
        actionable: false,
      },
      {
        actionable: true,
        subject: "Please reprint",
        category: "REVISION",
      },
    );

    expect(copied.actionable).toBe(true);
    expect(copied.subject).toBe("Please reprint");
    expect(copied.category).toBe("REVISION");
  });
});

describe("solved auto-close cutoff", () => {
  const now = new Date("2026-08-30T12:00:00.000Z");

  it("is due after four days solved", () => {
    expect(isDueForAutoClose(new Date("2026-08-26T12:00:00.000Z"), now)).toBe(
      true,
    );
    expect(isDueForAutoClose(new Date("2026-08-26T12:00:01.000Z"), now)).toBe(
      false,
    );
  });

  it("is not due when resolvedAt is missing", () => {
    expect(isDueForAutoClose(null, now)).toBe(false);
  });

  it("uses a four-day window", () => {
    expect(AUTO_CLOSE_RESOLVED_AFTER_MS).toBe(4 * 24 * 60 * 60 * 1000);
  });
});
