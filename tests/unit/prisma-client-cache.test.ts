import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cache = globalThis as typeof globalThis & {
  pixofixPrisma?: unknown;
  pixofixPrismaConstructor?: unknown;
};

function clientClass(hasAttachmentMetadata: boolean) {
  return class TestPrismaClient {
    $disconnect = vi.fn(async () => undefined);
    attachment = {
      findFirst: vi.fn(async () => {
        if (!hasAttachmentMetadata) {
          throw new Error(
            "Unknown field `gmailPartId` for select statement on model `Attachment`",
          );
        }
        return { gmailPartId: "1.2" };
      }),
    };
  };
}

async function loadClientModule(Client: ReturnType<typeof clientClass>) {
  vi.resetModules();
  vi.doMock("../../generated/prisma/client", () => ({ PrismaClient: Client }));
  return import("../../lib/prisma");
}

describe("Prisma client cache across schema regeneration", () => {
  beforeEach(() => {
    delete cache.pixofixPrisma;
    delete cache.pixofixPrismaConstructor;
    vi.stubEnv("APP_DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  });
  afterEach(() => {
    delete cache.pixofixPrisma;
    delete cache.pixofixPrismaConstructor;
    vi.doUnmock("../../generated/prisma/client");
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("reuses the connection pool across reloads when the generated client is unchanged", async () => {
    const Client = clientClass(true);
    const first = (await loadClientModule(Client)).getPrismaClient();
    const again = (await loadClientModule(Client)).getPrismaClient();
    expect(again).toBe(first);
    expect(first.$disconnect).not.toHaveBeenCalled();
  });

  it("replaces a stale client so the new ticket attachment fields can be queried", async () => {
    const before = (await loadClientModule(clientClass(false))).getPrismaClient();
    const after = (await loadClientModule(clientClass(true))).getPrismaClient();
    await expect(
      after.attachment.findFirst({ select: { gmailPartId: true } }),
    ).resolves.toEqual({ gmailPartId: "1.2" });
    expect(after).not.toBe(before);
    expect(before.$disconnect).toHaveBeenCalledOnce();
  });

  it("upgrades an existing global cache created before constructor tracking was added", async () => {
    const Old = clientClass(false);
    const old = new Old();
    cache.pixofixPrisma = old;
    const current = (await loadClientModule(clientClass(true))).getPrismaClient();
    await expect(
      current.attachment.findFirst({ select: { gmailPartId: true } }),
    ).resolves.toEqual({ gmailPartId: "1.2" });
    expect(old.$disconnect).toHaveBeenCalledOnce();
  });
});
