import type { Prisma, PrismaClient } from "../generated/prisma/client";

export async function withDatabaseIdentity<T>(
  prisma: PrismaClient,
  userId: string,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (!userId.trim()) {
    throw new Error("A database identity is required");
  }

  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`
      SELECT set_config('app.current_user_id', ${userId}, true)
    `;
    return operation(transaction);
  });
}
