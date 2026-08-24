import argon2 from "argon2";

import type { PrismaClient } from "../../generated/prisma/client";
import {
  changePasswordSchema,
  type ChangePasswordInput,
} from "./validation";
import { revokeOtherAuthSessions } from "./sessions";

export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 4,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export type PasswordChangeResult =
  | { ok: true }
  | { ok: false; message: string; fields?: Record<string, string[]> };

export async function changePassword(
  prisma: PrismaClient,
  userId: string,
  input: ChangePasswordInput,
  currentSessionId?: string,
): Promise<PasswordChangeResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check the highlighted password requirements.",
      fields: parsed.error.flatten().fieldErrors,
    };
  }

  const user = await prisma.user.findFirst({
    where: { id: userId, accountStatus: "ACTIVE" },
    include: { credential: true },
  });
  if (
    !user?.credential ||
    !(await argon2.verify(
      user.credential.passwordHash,
      parsed.data.currentPassword,
    ))
  ) {
    return { ok: false, message: "Current password is incorrect." };
  }
  const currentPasswordHash = user.credential.passwordHash;

  const newPasswordHash = await hashPassword(parsed.data.newPassword);

  const changed = await prisma.$transaction(async (transaction) => {
    const credential = await transaction.credential.updateMany({
      where: {
        userId,
        passwordHash: currentPasswordHash,
      },
      data: { passwordHash: newPasswordHash },
    });
    if (credential.count !== 1) {
      return false;
    }

    const account = await transaction.user.updateMany({
      where: { id: userId, accountStatus: "ACTIVE" },
      data: { mustChangePassword: false },
    });
    if (account.count !== 1) {
      throw new Error("Active account changed during password update");
    }

    await transaction.auditLog.create({
      data: {
        actorId: userId,
        targetId: userId,
        action: "PASSWORD_CHANGED",
        details: { algorithm: "argon2id" },
      },
    });
    if (currentSessionId) {
      await revokeOtherAuthSessions(transaction, userId, currentSessionId);
    }
    return true;
  });

  return changed
    ? { ok: true }
    : { ok: false, message: "Password changed elsewhere. Sign in again." };
}
