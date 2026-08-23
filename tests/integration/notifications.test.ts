import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  listNotifications,
  markNotificationRead,
  unreadNotificationCount,
} from "../../lib/notifications/server/notification-service";
import { processSlaBreaches } from "../../lib/tickets/server/sla-worker";
import {
  assignTicket,
  ingestInboundEmail,
} from "../../lib/tickets/server/ticket-service";

describe("in-app notifications", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, {
      migrationsPath: "prisma/migrations",
    });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("creates a notification for the assignee when a ticket is assigned", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-assign-n", "msg-assign-n"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);

    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });

    const notifications = await listNotifications(prisma, executive.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.title).toMatch(/assigned/i);
    expect(notifications[0]?.ticketId).toBe(ticket.id);
    await expect(unreadNotificationCount(prisma, executive.id)).resolves.toBe(
      1,
    );

    await markNotificationRead(prisma, {
      userId: executive.id,
      notificationId: notifications[0]!.id,
    });
    await expect(unreadNotificationCount(prisma, executive.id)).resolves.toBe(
      0,
    );
  });

  it("notifies the assignee on customer inbound to an assigned ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-inbound-n", "msg-1"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    await prisma.notification.deleteMany();

    await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-inbound-n", "msg-2", {
        subject: "Re: Printer issue",
      }),
    );

    const notifications = await listNotifications(prisma, executive.id);
    expect(notifications.some((n) => /replied|inbound|customer/i.test(n.title))).toBe(
      true,
    );
  });

  it("notifies assignee and admins on SLA breach", async () => {
    const mailbox = await createMailbox(prisma);
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "thread-sla-n", "msg-sla-n"),
    );
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE");
    await markExecutiveBusy(prisma, executive.id);
    await assignTicket(prisma, {
      ticketId: ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    await prisma.notification.deleteMany();

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        firstResponseDueAt: new Date("2026-08-16T01:00:00.000Z"),
        firstRespondedAt: null,
      },
    });

    await processSlaBreaches(prisma, new Date("2026-08-16T02:00:00.000Z"));

    const forExec = await listNotifications(prisma, executive.id);
    const forAdmin = await listNotifications(prisma, admin.id);
    expect(forExec.some((n) => /sla|breach|first response/i.test(n.title))).toBe(
      true,
    );
    expect(forAdmin.some((n) => /sla|breach|first response/i.test(n.title))).toBe(
      true,
    );
  });
});

async function createMailbox(prisma: PrismaClient) {
  return prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support-notify",
    },
  });
}

async function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId = role === "ADMIN" ? "2061" : "1348",
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: role === "ADMIN" ? "Admin User" : `Executive ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}

async function markExecutiveBusy(prisma: PrismaClient, userId: string) {
  await prisma.availabilityInterval.create({
    data: {
      userId,
      workDate: new Date("2026-08-16T00:00:00.000Z"),
      status: "BUSY",
      startedAt: new Date("2026-08-16T00:00:00.000Z"),
    },
  });
}

function inbound(
  mailboxId: string,
  threadId: string,
  messageId: string,
  extra: Partial<{ subject: string }> = {},
) {
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: extra.subject ?? "Printer issue",
    customerEmail: "customer@example.com",
    customerName: "Jordan Blake",
    fromAddress: "customer@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "The printer is offline.",
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
  };
}
