import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import type { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "../lib/auth/password";
import { strongPassword } from "../lib/auth/validation";
import { addActiveUserToOpenChannels } from "../lib/messages/server/message-service";
import { createPrismaClient } from "../lib/prisma";

export function assertSharedPassword(password: string): void {
  if (!strongPassword.safeParse(password).success) {
    throw new Error(
      "Password must be at least 8 characters and include upper-case, lower-case, and number characters",
    );
  }
}

export async function activateAllUsersWithSharedPassword(
  prisma: PrismaClient,
  password: string,
): Promise<number> {
  assertSharedPassword(password);
  const passwordHash = await hashPassword(password);
  const users = await prisma.user.findMany({ select: { id: true } });

  await prisma.$transaction(async (transaction) => {
    for (const user of users) {
      await transaction.user.update({
        where: { id: user.id },
        data: {
          accountStatus: "ACTIVE",
          mustChangePassword: false,
        },
      });
      await transaction.credential.upsert({
        where: { userId: user.id },
        create: { userId: user.id, passwordHash },
        update: { passwordHash },
      });
      await addActiveUserToOpenChannels(transaction, user.id);
    }
  });

  return users.length;
}

async function main(): Promise<void> {
  const password = process.argv[2] ?? "";
  if (password === "") {
    throw new Error("Pass the shared password as the first argument");
  }

  const prisma = createPrismaClient();
  try {
    const count = await activateAllUsersWithSharedPassword(prisma, password);
    console.info(`Activated ${count} users.`);
  } finally {
    await prisma.$disconnect();
  }
}

const entryPoint = process.argv[1]
  ? pathToFileURL(resolve(process.argv[1])).href
  : undefined;

if (entryPoint === import.meta.url) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`User activation failed: ${message}`);
    process.exitCode = 1;
  });
}
