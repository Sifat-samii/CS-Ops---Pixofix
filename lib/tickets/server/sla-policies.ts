import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { DEFAULT_SLA_POLICIES } from "../domain/priority";

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function ensureSlaPolicies(prisma: DbClient) {
  for (const [priority, policy] of Object.entries(DEFAULT_SLA_POLICIES)) {
    await prisma.slaPolicy.upsert({
      where: { priority: priority as keyof typeof DEFAULT_SLA_POLICIES },
      update: {},
      create: {
        priority: priority as keyof typeof DEFAULT_SLA_POLICIES,
        firstResponseMinutes: policy.firstResponseMinutes,
        resolutionMinutes: policy.resolutionMinutes,
      },
    });
  }
}
