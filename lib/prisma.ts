import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client";

function poolMax(): number {
  const parsed = Number.parseInt(process.env.DATABASE_POOL_MAX ?? "10", 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 10;
  }
  return parsed;
}

export function createPrismaClient(
  databaseUrl = process.env.APP_DATABASE_URL,
) {
  if (!databaseUrl) {
    throw new Error("APP_DATABASE_URL is required");
  }

  const adapter = new PrismaPg({
    connectionString: databaseUrl,
    max: poolMax(),
  });

  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as typeof globalThis & {
  pixofixPrisma?: PrismaClient;
  pixofixPrismaConstructor?: typeof PrismaClient;
};

export function getPrismaClient(): PrismaClient {
  if (
    !globalForPrisma.pixofixPrisma ||
    globalForPrisma.pixofixPrismaConstructor !== PrismaClient
  ) {
    // Hot reload preserves globals, including clients generated for an older schema.
    const previous = globalForPrisma.pixofixPrisma;
    const current = createPrismaClient();
    globalForPrisma.pixofixPrisma = current;
    globalForPrisma.pixofixPrismaConstructor = PrismaClient;
    void previous?.$disconnect().catch(() => {
      console.warn("Could not disconnect the retired Prisma client");
    });
  }
  return globalForPrisma.pixofixPrisma;
}
