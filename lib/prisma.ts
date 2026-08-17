import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client";

export function createPrismaClient(
  databaseUrl = process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL,
) {
  if (!databaseUrl) {
    throw new Error("APP_DATABASE_URL is required");
  }

  const adapter = new PrismaPg({ connectionString: databaseUrl });

  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as typeof globalThis & {
  pixofixPrisma?: PrismaClient;
};

export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.pixofixPrisma) {
    globalForPrisma.pixofixPrisma = createPrismaClient();
  }
  return globalForPrisma.pixofixPrisma;
}
