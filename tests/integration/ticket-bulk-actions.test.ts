import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { assignTicket, ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

const { getPrismaClientMock, requireRoleMock, requireUserMock, revalidatePathMock } =
  vi.hoisted(() => {
    const prismaRef: { current: PrismaClient | null } = { current: null };
    return {
      getPrismaClientMock: vi.fn(() => {
        if (!prismaRef.current) {
          throw new Error("Prisma test client is not set.");
        }
        return prismaRef.current;
      }),
      requireUserMock: vi.fn(),
      requireRoleMock: vi.fn(),
      revalidatePathMock: vi.fn(),
      prismaRef,
    };
  });

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("../../lib/auth/guards", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/auth/guards")>();
  return {
    ...actual,
    requireUser: requireUserMock,
    requireRole: requireRoleMock,
  };
});

vi.mock("../../lib/prisma", () => ({
  getPrismaClient: getPrismaClientMock,
}));

describe("bulkTicketAction tags", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
    revalidatePathMock.mockReset();
    requireRoleMock.mockReset();
    requireUserMock.mockReset();
    getPrismaClientMock.mockImplementation(() => prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("applies tag add per ticket and reports partial failures", async () => {
    const { bulkTicketAction } = await import("../../app/(protected)/tickets/actions");
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "9001");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "9002");
    const other = await createUser(prisma, "CS_EXECUTIVE", "9003");
    await markExecutiveBusy(prisma, owner.id);
    await markExecutiveBusy(prisma, other.id);

    const first = (await ingestInboundEmail(prisma, inbound(mailbox.id, "bulk-tag-1", "b1"))).ticket;
    const second = (await ingestInboundEmail(prisma, inbound(mailbox.id, "bulk-tag-2", "b2"))).ticket;
    await assignTicket(prisma, { ticketId: first.id, assigneeId: owner.id, actor: admin });
    await assignTicket(prisma, { ticketId: second.id, assigneeId: other.id, actor: admin });

    requireUserMock.mockResolvedValue({ id: owner.id, role: "CS_EXECUTIVE" });

    const result = await bulkTicketAction({
      ticketIds: [first.id, second.id],
      operation: { kind: "tag-add", tag: "VIP" },
    });
    expect(requireRoleMock).not.toHaveBeenCalled();

    expect(result.attempted).toBe(2);
    expect(result.succeeded).toBe(1);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]?.ticketId).toBe(second.id);
    expect(result.failed[0]?.reason).toMatch(/not assigned/i);

    const firstAfter = await prisma.ticket.findUniqueOrThrow({ where: { id: first.id } });
    const secondAfter = await prisma.ticket.findUniqueOrThrow({ where: { id: second.id } });
    expect(firstAfter.tags).toEqual(["vip"]);
    expect(secondAfter.tags).toEqual([]);
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/support-desk");
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/tickets");
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/assigned-task");
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/assignment");
    expect(revalidatePathMock).toHaveBeenCalledWith(`/workspace/tickets/${first.id}`);
    expect(revalidatePathMock).not.toHaveBeenCalledWith(`/workspace/tickets/${second.id}`);
  });

  it("applies tag remove per ticket and reports partial failures", async () => {
    const { bulkTicketAction } = await import("../../app/(protected)/tickets/actions");
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN", "9101");
    const owner = await createUser(prisma, "CS_EXECUTIVE", "9102");
    const other = await createUser(prisma, "CS_EXECUTIVE", "9103");
    await markExecutiveBusy(prisma, owner.id);
    await markExecutiveBusy(prisma, other.id);

    const first = (await ingestInboundEmail(prisma, inbound(mailbox.id, "bulk-remove-1", "r1"))).ticket;
    const second = (await ingestInboundEmail(prisma, inbound(mailbox.id, "bulk-remove-2", "r2"))).ticket;
    await prisma.ticket.update({
      where: { id: first.id },
      data: { tags: ["vip", "follow-up"] },
    });
    await prisma.ticket.update({
      where: { id: second.id },
      data: { tags: ["vip", "follow-up"] },
    });
    await assignTicket(prisma, { ticketId: first.id, assigneeId: owner.id, actor: admin });
    await assignTicket(prisma, { ticketId: second.id, assigneeId: other.id, actor: admin });

    requireUserMock.mockResolvedValue({ id: owner.id, role: "CS_EXECUTIVE" });

    const result = await bulkTicketAction({
      ticketIds: [first.id, second.id],
      operation: { kind: "tag-remove", tag: "VIP" },
    });

    expect(result.attempted).toBe(2);
    expect(result.succeeded).toBe(1);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]?.ticketId).toBe(second.id);
    expect(result.failed[0]?.reason).toMatch(/not assigned/i);

    const firstAfter = await prisma.ticket.findUniqueOrThrow({ where: { id: first.id } });
    const secondAfter = await prisma.ticket.findUniqueOrThrow({ where: { id: second.id } });
    expect(firstAfter.tags).toEqual(["follow-up"]);
    expect(secondAfter.tags).toEqual(["vip", "follow-up"]);
    expect(revalidatePathMock).toHaveBeenCalledWith(`/workspace/tickets/${first.id}`);
    expect(revalidatePathMock).not.toHaveBeenCalledWith(`/workspace/tickets/${second.id}`);
  });

  it("refuses executive Claim and Release from Ticket Views", async () => {
    const { bulkTicketAction } = await import("../../app/(protected)/tickets/actions");
    const mailbox = await createMailbox(prisma);
    const owner = await createUser(prisma, "CS_EXECUTIVE", "9202");
    const queued = (await ingestInboundEmail(prisma, inbound(mailbox.id, "bulk-take", "t1"))).ticket;
    const mine = (await ingestInboundEmail(prisma, inbound(mailbox.id, "bulk-rel", "t2"))).ticket;
    await prisma.ticketAssignment.create({
      data: {
        ticketId: mine.id,
        assigneeId: owner.id,
        source: "SELF",
      },
    });

    requireUserMock.mockResolvedValue({ id: owner.id, role: "CS_EXECUTIVE" });

    const takeResult = await bulkTicketAction({
      ticketIds: [queued.id],
      operation: { kind: "take" },
    });
    expect(takeResult.error).toBe(
      "Claim and Release from Ticket Management are Admin only. Use Support Desk.",
    );
    expect(takeResult.succeeded).toBe(0);

    const releaseResult = await bulkTicketAction({
      ticketIds: [mine.id],
      operation: { kind: "release" },
    });
    expect(releaseResult.error).toBe(
      "Claim and Release from Ticket Management are Admin only. Use Support Desk.",
    );
    expect(releaseResult.succeeded).toBe(0);
    await expect(
      prisma.ticketAssignment.findUnique({ where: { ticketId: mine.id } }),
    ).resolves.not.toBeNull();
  });
});

async function createMailbox(prisma: PrismaClient) {
  return prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "gmail-bulk-test",
    },
  });
}

function inbound(mailboxId: string, threadId: string, messageId: string) {
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: "Need help",
    customerEmail: `${threadId}@example.com`,
    fromAddress: `${threadId}@example.com`,
    toAddresses: ["support@pixofix.test"],
    textBody: "Please help",
    sentAt: new Date("2026-08-29T09:00:00.000Z"),
  };
}

async function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId: string,
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: `${role} ${employeeId}`,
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
