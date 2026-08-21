import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

import argon2 from "argon2";

import type { PrismaClient } from "../generated/prisma/client";
import { strongPassword } from "../lib/auth/validation";
import { addActiveUserToOpenChannels } from "../lib/messages/server/message-service";
import { createPrismaClient } from "../lib/prisma";

export type AdminCandidate = {
  employeeId: string;
  role: "ADMIN" | "CS_EXECUTIVE";
};

export function assertAdminCandidate(
  candidate: AdminCandidate,
): AdminCandidate {
  if (candidate.role !== "ADMIN") {
    throw new Error("Selected employee ID does not belong to an Admin");
  }

  return candidate;
}

export function assertStrongPassword(password: string): void {
  if (!strongPassword.safeParse(password).success) {
    throw new Error(
      "Password must be at least 8 characters and include upper-case, lower-case, and number characters",
    );
  }
}

export async function activateAdminWithCredential(
  prisma: PrismaClient,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const activation = await transaction.user.updateMany({
      where: {
        id: userId,
        role: "ADMIN",
        accountStatus: { in: ["PENDING_ACTIVATION", "ACTIVE"] },
      },
      data: {
        accountStatus: "ACTIVE",
        mustChangePassword: true,
      },
    });

    if (activation.count !== 1) {
      throw new Error("Selected user is not an eligible Admin");
    }

    await transaction.credential.upsert({
      where: { userId },
      create: {
        userId,
        passwordHash,
      },
      update: { passwordHash },
    });
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        targetId: userId,
        action: "ADMIN_BOOTSTRAPPED",
        details: {
          algorithm: "argon2id",
          mustChangePassword: true,
        },
      },
    });
    await addActiveUserToOpenChannels(transaction, userId);
  });
}

type HiddenInputStream = {
  isRaw?: boolean;
  isTTY?: boolean;
  off(event: "data", listener: (chunk: Buffer | string) => void): unknown;
  on(event: "data", listener: (chunk: Buffer | string) => void): unknown;
  pause(): unknown;
  resume(): unknown;
  setRawMode?(mode: boolean): unknown;
};

type HiddenOutputStream = {
  isTTY?: boolean;
  write(value: string): unknown;
};

export async function readHiddenInput({
  input,
  output,
  prompt,
}: {
  input: HiddenInputStream;
  output: HiddenOutputStream;
  prompt: string;
}): Promise<string> {
  const setRawMode = input.setRawMode?.bind(input);

  if (!input.isTTY || !output.isTTY || !setRawMode) {
    throw new Error("Admin bootstrap requires an interactive TTY");
  }

  output.write(prompt);
  const wasRaw = Boolean(input.isRaw);

  return new Promise((resolvePassword, reject) => {
    let password = "";

    const cleanup = () => {
      input.off("data", onData);
      setRawMode(wasRaw);
      input.pause();
      output.write("\n");
    };

    const onData = (chunk: Buffer | string) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Admin bootstrap cancelled"));
          return;
        }

        if (character === "\r" || character === "\n") {
          cleanup();
          resolvePassword(password);
          return;
        }

        if (character === "\u007f" || character === "\b") {
          password = password.slice(0, -1);
        } else if (character >= " ") {
          password += character;
        }
      }
    };

    setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Admin bootstrap is interactive only");
  }

  const prisma = createPrismaClient();
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      orderBy: { employeeId: "asc" },
      select: { employeeId: true, name: true },
    });

    if (admins.length === 0) {
      throw new Error("No Admin users exist; import employees first");
    }

    console.info("Available Admins:");
    for (const admin of admins) {
      console.info(`- ${admin.employeeId}: ${admin.name}`);
    }

    const employeeId = (await prompt.question("Admin employee ID: ")).trim();
    prompt.close();
    const selectedUser = await prisma.user.findUnique({
      where: { employeeId },
      select: { id: true, employeeId: true },
    });

    if (!selectedUser) {
      throw new Error("Employee ID was not found");
    }

    const password = await readHiddenInput({
      input: process.stdin,
      output: process.stdout,
      prompt: "New password: ",
    });
    const confirmation = await readHiddenInput({
      input: process.stdin,
      output: process.stdout,
      prompt: "Confirm password: ",
    });

    if (password !== confirmation) {
      throw new Error("Passwords do not match");
    }

    assertStrongPassword(password);
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 4,
    });

    await activateAdminWithCredential(prisma, selectedUser.id, passwordHash);

    console.info(`Admin ${selectedUser.employeeId} activated.`);
  } finally {
    prompt.close();
    await prisma.$disconnect();
  }
}

const entryPoint = process.argv[1]
  ? pathToFileURL(resolve(process.argv[1])).href
  : undefined;

if (entryPoint === import.meta.url) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`Admin bootstrap failed: ${message}`);
    process.exitCode = 1;
  });
}
