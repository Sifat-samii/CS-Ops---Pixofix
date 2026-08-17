import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { withDatabaseIdentity } from "../../lib/db-identity";

describe("transaction-scoped database identity", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("sets app.current_user_id only inside the transaction", async () => {
    const inside = await withDatabaseIdentity(
      prisma,
      "user-for-future-owned-records",
      async (transaction) => {
        const [row] = await transaction.$queryRaw<
          Array<{ currentUserId: string | null }>
        >`SELECT current_setting('app.current_user_id', true) AS "currentUserId"`;
        return row?.currentUserId;
      },
    );

    expect(inside).toBe("user-for-future-owned-records");

    const [outside] = await prisma.$queryRaw<
      Array<{ currentUserId: string | null }>
    >`SELECT current_setting('app.current_user_id', true) AS "currentUserId"`;
    expect(outside?.currentUserId ?? "").toBe("");
  });

  it("rejects an empty or whitespace-only database identity", async () => {
    const operation = async () => "should not run";

    await expect(withDatabaseIdentity(prisma, "", operation)).rejects.toThrow(
      "A database identity is required",
    );
    await expect(withDatabaseIdentity(prisma, "   ", operation)).rejects.toThrow(
      "A database identity is required",
    );
  });
});
