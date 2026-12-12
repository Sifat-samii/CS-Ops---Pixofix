import { describe, expect, it } from "vitest";

import { toTicketDetailWorkspace } from "../../lib/tickets/server/ticket-detail";

const openedAt = new Date("2026-08-31T10:00:00.000Z");

function sourceTicket(overrides: {
  assignment?: {
    assigneeId: string;
    assignee: { id: string; name: string; employeeId: string };
  } | null;
  messages?: Array<{
    id: string;
    direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
    delivery: "SENT" | "HELD";
    fromAddress: string;
    toAddresses: string[];
    ccAddresses: string[];
    subject: string;
    textBody: string;
    sentAt: Date;
    createdBy: { name: string; designation: string } | null;
    attachments: Array<{
      id: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      scanStatus: string;
    }>;
  }>;
} = {}) {
  return {
    id: "t1",
    number: "S-12",
    subject: "Need files",
    customerEmail: "ada@studio.test",
    customerName: "Ada Lovelace",
    createdAt: openedAt,
    status: "OPEN" as const,
    priority: "MEDIUM" as const,
    category: "COMMUNICATION" as const,
    intakeChannel: "EMAIL" as const,
    actionable: true,
    projectReference: "PR-9",
    clientDueAt: null,
    clientDueLabel: "Friday",
    gmailThreadId: "thread-1",
    tags: ["rush"],
    mailbox: { address: "support@pixofix.test" },
    messages: overrides.messages ?? [
      {
        id: "m1",
        direction: "INBOUND" as const,
        delivery: "SENT" as const,
        fromAddress: "ada@studio.test",
        toAddresses: ["support@pixofix.test"],
        ccAddresses: ["ops@studio.test"],
        subject: "Need files",
        textBody: "Please send the retouched set.",
        sentAt: openedAt,
        createdBy: null,
        attachments: [],
      },
    ],
    statusEvents: [] as Array<{ id: string; toStatus: "OPEN"; reason: string }>,
    attachments: [] as Array<{
      id: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      scanStatus: string;
    }>,
    fileLinks: [] as Array<{
      id: string;
      url: string;
      host: string;
      provider: string;
    }>,
    aiInsights: [] as Array<{
      id: string;
      status: string;
      category: string | null;
      priority: "MEDIUM" | null;
      summary: string | null;
      suggestedReply: string | null;
    }>,
    firstRespondedAt: null,
    client: { id: "c1", internalName: "Studio" },
    assignment: overrides.assignment === undefined
      ? {
          assigneeId: "exec-1",
          assignee: { id: "exec-1", name: "Ada Khan", employeeId: "E1" },
        }
      : overrides.assignment,
    followUpOf: null,
    followUps: [],
  };
}

const admin = {
  id: "admin-1",
  name: "Sifat Sami",
  designation: "Administrator",
  employeeId: "A1",
  role: "ADMIN" as const,
};

describe("toTicketDetailWorkspace", () => {
  it("builds Conversation CC, canWork, and agents from the loaded ticket", () => {
    const workspace = toTicketDetailWorkspace({
      user: admin,
      ticket: sourceTicket(),
      related: [{ id: "t2", number: "S-11", subject: "Earlier" }],
      templates: [{ id: "tpl1", title: "Files received", body: "Noted." }],
      presence: [{ name: "Ada Khan", state: "REPLYING" }],
      activity: [],
      guidance: [
        {
          id: "sop1",
          code: "SOP-CS-01",
          title: "New order",
          description: "Take and confirm.",
        },
      ],
      history: [
        {
          id: "t1",
          number: "S-12",
          subject: "Need files",
          status: "OPEN",
          createdAt: openedAt,
          messages: [{ textBody: "Please send the retouched set." }],
        },
      ],
      client: {
        id: "c1",
        internalName: "Studio",
        companyName: "Studio Ltd",
        country: "US",
        timeZone: "America/New_York",
        notes: "VIP",
        houseAccount: false,
        complete: true,
        contacts: [
          {
            id: "ct1",
            name: "Ada",
            email: "ada@studio.test",
            kind: "POC",
            sortOrder: 0,
          },
        ],
        createdAt: openedAt,
        updatedAt: openedAt,
      },
      followerState: {
        candidates: [{ id: "exec-2", name: "Ben", employeeId: "E2" }],
        extras: [{ user: { id: "admin-1", name: "Sifat Sami", employeeId: "A1" } }],
      },
      executives: [{ id: "exec-1", name: "Ada Khan", employeeId: "E1" }],
    });

    expect(workspace.canAssign).toBe(true);
    expect(workspace.canWork).toBe(true);
    expect(workspace.agents.map((agent) => agent.id)).toEqual([
      "admin-1",
      "exec-1",
    ]);
    expect(workspace.initialCc).toEqual(["ops@studio.test"]);
    expect(workspace.presence.replyBlocked).toBe(true);
    expect(workspace.presence.lines).toEqual(["Ada Khan is drafting a reply"]);
    expect(workspace.history[0]?.preview).toBe("Please send the retouched set.");
    expect(workspace.mergeContext.customerFirstName).toBe("Ada");
    expect(workspace.ticket.mailboxAddress).toBe("support@pixofix.test");
    expect(workspace.ticket.assignee).toEqual({
      id: "exec-1",
      name: "Ada Khan",
    });
  });

  it("keeps a follower-only executive from working the ticket", () => {
    const workspace = toTicketDetailWorkspace({
      user: {
        id: "exec-2",
        name: "Ben Cole",
        designation: "CS Executive",
        employeeId: "E2",
        role: "CS_EXECUTIVE",
      },
      ticket: sourceTicket(),
      related: [],
      templates: [],
      presence: [],
      activity: [],
      guidance: [],
      history: [],
      client: null,
      followerState: { candidates: [], extras: [] },
      executives: [{ id: "exec-1", name: "Ada Khan", employeeId: "E1" }],
    });

    expect(workspace.canWork).toBe(false);
    expect(workspace.canAssign).toBe(false);
    expect(workspace.presence.replyBlocked).toBe(false);
  });

  it("maps a CLEAN pdf attachment onto the first workspace message", () => {
    const workspace = toTicketDetailWorkspace({
      user: admin,
      ticket: sourceTicket({
        messages: [
          {
            id: "m1",
            direction: "INBOUND",
            delivery: "SENT",
            fromAddress: "ada@studio.test",
            toAddresses: ["support@pixofix.test"],
            ccAddresses: ["ops@studio.test"],
            subject: "Need files",
            textBody: "Please send the retouched set.",
            sentAt: openedAt,
            createdBy: null,
            attachments: [
              {
                id: "att-1",
                fileName: "proof.pdf",
                mimeType: "application/pdf",
                sizeBytes: 12_345,
                scanStatus: "CLEAN",
              },
            ],
          },
        ],
      }),
      related: [],
      templates: [],
      presence: [],
      activity: [],
      guidance: [],
      history: [],
      client: null,
      followerState: { candidates: [], extras: [] },
      executives: [],
    });

    expect(workspace.ticket.messages[0]?.attachments[0]?.fileName).toBe(
      "proof.pdf",
    );
  });
});
