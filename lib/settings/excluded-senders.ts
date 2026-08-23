import type { Prisma, PrismaClient } from "../../generated/prisma/client";

export const EXCLUDED_SENDERS_SETTING_KEY = "excludedSenders";

export function normalizeSenderAddress(address: string): string {
  return address.trim().toLowerCase();
}

export function isExcludedSender(
  fromAddress: string,
  excludedSenders: readonly string[],
): boolean {
  const normalized = normalizeSenderAddress(fromAddress);
  return excludedSenders.some(
    (candidate) => normalizeSenderAddress(candidate) === normalized,
  );
}

type SettingsDb = PrismaClient | Prisma.TransactionClient;

export async function getExcludedSenders(db: SettingsDb): Promise<string[]> {
  const row = await db.systemSetting.findUnique({
    where: { key: EXCLUDED_SENDERS_SETTING_KEY },
  });
  if (!row || !Array.isArray(row.value)) {
    return [];
  }
  return row.value.filter((entry): entry is string => typeof entry === "string");
}

export async function setExcludedSenders(
  prisma: PrismaClient,
  senders: string[],
): Promise<string[]> {
  const normalized = [
    ...new Set(senders.map((entry) => entry.trim()).filter(Boolean)),
  ];
  await prisma.systemSetting.upsert({
    where: { key: EXCLUDED_SENDERS_SETTING_KEY },
    create: {
      key: EXCLUDED_SENDERS_SETTING_KEY,
      value: normalized,
    },
    update: {
      value: normalized,
    },
  });
  return normalized;
}
