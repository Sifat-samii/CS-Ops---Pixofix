import { describe, expect, it } from "vitest";

import { classifyInboundEmail } from "../../lib/tickets/domain/classify";
import { mailboxPurpose } from "../../lib/tickets/domain/mailbox-purpose";
import { workstreamForMailbox } from "../../lib/tickets/domain/workstream";

describe("mailboxPurpose", () => {
  it("maps portal addresses and defaults the rest to CLIENT", () => {
    expect(mailboxPurpose("orderdatadesh@gmail.com")).toBe("PORTAL");
    expect(mailboxPurpose("cs.datadesh@gmail.com")).toBe("PORTAL");
    expect(mailboxPurpose("OrderData@pixofix.test")).toBe("PORTAL");
    expect(mailboxPurpose("support@pixofix.com")).toBe("CLIENT");
    expect(mailboxPurpose("support@pixofix.test")).toBe("CLIENT");
  });

  it("stores support mail as CLIENT_SUPPORT and portal mail as ORDER_DESK", () => {
    expect(workstreamForMailbox("support@pixofix.test")).toBe("CLIENT_SUPPORT");
    expect(workstreamForMailbox("cs.datadesh@gmail.com")).toBe("ORDER_DESK");
    expect(workstreamForMailbox("orderdata@pixofix.test")).toBe("ORDER_DESK");
  });
});

describe("classifyInboundEmail", () => {
  const client = {
    mailboxAddress: "support@pixofix.test",
    fromAddress: "ada@client.com",
  };

  it("marks OOO and bounces as non-actionable OOO_BOUNCE", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "mailer-daemon@google.com",
        subject: "Delivery Status Notification",
        textBody: "bounce",
      }),
    ).toEqual({
      category: "OOO_BOUNCE",
      intakeChannel: "EMAIL",
      actionable: false,
    });
    expect(
      classifyInboundEmail({
        ...client,
        subject: "Out of Office",
        textBody: "I am away",
        autoSubmitted: "auto-replied",
      }).actionable,
    ).toBe(false);
  });

  it("marks empty viewed-file receipts as non-actionable SYSTEM_NOTIFICATION", () => {
    const result = classifyInboundEmail({
      ...client,
      fromAddress: "noreply@dropbox.com",
      subject: "Ada viewed your file",
      textBody: "viewed your file",
    });
    expect(result).toMatchObject({
      category: "SYSTEM_NOTIFICATION",
      actionable: false,
    });
  });

  it("keeps operational mail from a noreply sender actionable", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "noreply@vendor.example",
        subject: "Production schedule updated",
        textBody: "The overnight production window now starts at 11 PM.",
      }),
    ).toEqual({
      category: "COMMUNICATION",
      intakeChannel: "EMAIL",
      actionable: true,
    });
  });

  it("does not treat a plain Dropbox mention as a file-host URL", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "noreply@marketing.example",
        subject: "Special storage offer",
        textBody: "Dropbox.com is unavailable on your plan. Unsubscribe anytime.",
      }),
    ).toEqual({
      category: "SYSTEM_NOTIFICATION",
      intakeChannel: "EMAIL",
      actionable: false,
    });
  });

  it("classifies portal mailbox as NEW_ORDER PORTAL", () => {
    expect(
      classifyInboundEmail({
        mailboxAddress: "orderdata@pixofix.test",
        fromAddress: "portal@pixofix.com",
        subject: "New order 25033",
        textBody: "Order: 25033",
      }),
    ).toEqual({
      category: "NEW_ORDER",
      intakeChannel: "PORTAL",
      actionable: true,
    });
  });

  it("keeps Dropbox share links as NEW_ORDER EXTERNAL_LINK work", () => {
    expect(
      classifyInboundEmail({
        ...client,
        subject: "Files for YETI",
        textBody: "Please use https://www.dropbox.com/s/abc/files",
      }),
    ).toEqual({
      category: "NEW_ORDER",
      intakeChannel: "EXTERNAL_LINK",
      actionable: true,
    });
  });

  it("marks unmatched platform notifications as noise", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "no-reply@frame.io",
        subject: "New comment",
        textBody: "left a comment on https://app.frame.io/reviews/abc",
      }),
    ).toMatchObject({
      category: "SYSTEM_NOTIFICATION",
      actionable: false,
    });
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "notifications@monday.com",
        subject: "You were assigned an item",
        textBody: "assigned you an item",
      }),
    ).toMatchObject({
      category: "SYSTEM_NOTIFICATION",
      actionable: false,
    });
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "noreply@microsoft.com",
        subject: "SharePoint",
        textBody: "A file was shared with you",
      }).actionable,
    ).toBe(false);
  });

  it("keeps platform mail as work when it matches a registered client", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "notifications@monday.com",
        subject: "You were assigned an item",
        textBody: "assigned you an item",
        knownClient: true,
      }).actionable,
    ).toBe(true);
  });

  it("marks unmatched platform mail as noise even on the portal mailbox", () => {
    expect(
      classifyInboundEmail({
        mailboxAddress: "orderdata@pixofix.test",
        fromAddress: "notifications@monday.com",
        subject: "You were assigned an item",
        textBody: "assigned you an item",
      }),
    ).toMatchObject({
      category: "SYSTEM_NOTIFICATION",
      actionable: false,
    });
  });

  it("keeps potential-client mail as work including Frame.io links in the body", () => {
    expect(
      classifyInboundEmail({
        ...client,
        fromAddress: "ada@outlook.com",
        subject: "Revision on the review",
        textBody: "left a comment on https://app.frame.io/reviews/abc",
      }),
    ).toMatchObject({
      category: "REVISION",
      actionable: true,
    });
  });
});
