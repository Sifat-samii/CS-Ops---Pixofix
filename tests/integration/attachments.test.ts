import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { MemoryAntivirus } from "../../lib/antivirus/memory";
import {
  ingestAttachment,
  loadTicketAttachment,
  signedDownloadUrl,
} from "../../lib/attachments/pipeline";
import { MemoryObjectStore } from "../../lib/storage/memory";
import { TICKET_ATTACHMENT_ERRORS } from "../../lib/tickets/domain/attachments";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

describe("email attachment pipeline", () => {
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

  it("loads clean bytes for the assignee, a follower, and an Admin", async () => {
    const { ticket, mailboxId, executiveId, otherId, followerId, adminId } =
      await seedTicket(prisma);
    const store = new MemoryObjectStore();
    const body = Buffer.from("%PDF-clean");
    const attachment = await ingestAttachment(
      prisma,
      store,
      new MemoryAntivirus("CLEAN"),
      {
        ticketId: ticket.id,
        mailboxId,
        fileName: "error.pdf",
        mimeType: "application/pdf",
        body,
      },
    );

    expect(attachment.scanStatus).toBe("CLEAN");
    const loaded = await loadTicketAttachment(prisma, store, {
      attachmentId: attachment.id,
      actor: { id: executiveId, role: "CS_EXECUTIVE" },
    });
    expect(loaded.body.equals(body)).toBe(true);
    expect(loaded.attachment.id).toBe(attachment.id);

    await expect(
      loadTicketAttachment(prisma, store, {
        attachmentId: attachment.id,
        actor: { id: otherId, role: "CS_EXECUTIVE" },
      }),
    ).rejects.toThrow(TICKET_ATTACHMENT_ERRORS.DOWNLOAD);

    const followerLoaded = await loadTicketAttachment(prisma, store, {
      attachmentId: attachment.id,
      actor: { id: followerId, role: "CS_EXECUTIVE" },
    });
    expect(followerLoaded.body.equals(body)).toBe(true);

    const adminLoaded = await loadTicketAttachment(prisma, store, {
      attachmentId: attachment.id,
      actor: { id: adminId, role: "ADMIN" },
    });
    expect(adminLoaded.body.equals(body)).toBe(true);

    await expect(
      signedDownloadUrl(prisma, store, {
        attachmentId: attachment.id,
        requesterId: executiveId,
        role: "CS_EXECUTIVE",
      }),
    ).resolves.toBe(`/api/tickets/attachments/${attachment.id}`);
  });

  it("never exposes an infected file", async () => {
    const { ticket, mailboxId, executiveId } = await seedTicket(prisma);
    const store = new MemoryObjectStore();
    const attachment = await ingestAttachment(
      prisma,
      store,
      new MemoryAntivirus("INFECTED"),
      {
        ticketId: ticket.id,
        mailboxId,
        fileName: "payload.pdf",
        mimeType: "application/pdf",
        body: Buffer.from("infected"),
      },
    );
    expect(attachment.scanStatus).toBe("INFECTED");
    await expect(
      loadTicketAttachment(prisma, store, {
        attachmentId: attachment.id,
        actor: { id: executiveId, role: "CS_EXECUTIVE" },
      }),
    ).rejects.toThrow(TICKET_ATTACHMENT_ERRORS.DOWNLOAD);
  });
});

async function seedTicket(prisma: PrismaClient) {
  const mailbox = await prisma.emailMailbox.create({
    data: { address: "support@pixofix.test", googleUserId: "g-1" },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "th-att",
    gmailMessageId: "m-att",
    subject: "Attachment",
    customerEmail: "ada@example.com",
    fromAddress: "ada@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "See attached",
    sentAt: new Date(),
  });
  const executive = await prisma.user.create({
    data: {
      employeeId: "1348",
      name: "Exec",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  const other = await prisma.user.create({
    data: {
      employeeId: "1349",
      name: "Other",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  const follower = await prisma.user.create({
    data: {
      employeeId: "1350",
      name: "Follower",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  const admin = await prisma.user.create({
    data: {
      employeeId: "1001",
      name: "Admin",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
    },
  });
  await prisma.ticketAssignment.create({
    data: { ticketId: ticket.id, assigneeId: executive.id },
  });
  await prisma.ticketFollower.create({
    data: {
      ticketId: ticket.id,
      userId: follower.id,
      createdById: admin.id,
    },
  });
  return {
    ticket,
    mailboxId: mailbox.id,
    executiveId: executive.id,
    otherId: other.id,
    followerId: follower.id,
    adminId: admin.id,
  };
}
