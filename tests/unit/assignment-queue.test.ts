import { describe, expect, it } from "vitest";

import {
  DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB,
  queueMailboxEmptyCopy,
  queueMailboxTabAfterUnassign,
  queuedTicketsForMailbox,
} from "../../lib/tickets/domain/assignment-queue";

describe("queuedTicketsForMailbox", () => {
  const queue = [
    { id: "s1", mailboxAddress: "support@pixofix.test" },
    { id: "d1", mailboxAddress: "cs.datadesh@gmail.com" },
    { id: "s2", mailboxAddress: "support@pixofix.com" },
    { id: "d2", mailboxAddress: "orderdata@pixofix.test" },
  ];

  it("defaults the Queue tab to Client mail", () => {
    expect(DEFAULT_ASSIGNMENT_QUEUE_MAILBOX_TAB).toBe("CLIENT");
  });

  it("keeps only Client mail on the Client tab", () => {
    expect(
      queuedTicketsForMailbox(queue, "CLIENT").map((ticket) => ticket.id),
    ).toEqual(["s1", "s2"]);
  });

  it("keeps only Portal mail on the Portal tab", () => {
    expect(
      queuedTicketsForMailbox(queue, "PORTAL").map((ticket) => ticket.id),
    ).toEqual(["d1", "d2"]);
  });
});

describe("queueMailboxTabAfterUnassign", () => {
  it("switches the Queue tab to the dropped ticket's mailbox", () => {
    expect(
      queueMailboxTabAfterUnassign("CLIENT", "cs.datadesh@gmail.com"),
    ).toBe("PORTAL");
    expect(
      queueMailboxTabAfterUnassign("PORTAL", "support@pixofix.test"),
    ).toBe("CLIENT");
    expect(
      queueMailboxTabAfterUnassign("CLIENT", "support@pixofix.test"),
    ).toBe("CLIENT");
  });

  it("keeps the current tab when the dropped ticket is missing", () => {
    expect(queueMailboxTabAfterUnassign("PORTAL", undefined)).toBe("PORTAL");
  });
});

describe("queueMailboxEmptyCopy", () => {
  it("names the empty mailbox instead of a generic queue", () => {
    expect(queueMailboxEmptyCopy("CLIENT")).toBe("No client mail waiting.");
    expect(queueMailboxEmptyCopy("PORTAL")).toBe("No portal mail waiting.");
  });
});
