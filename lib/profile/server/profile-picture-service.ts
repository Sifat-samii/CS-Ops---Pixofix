import { randomUUID } from "node:crypto";

import type { PrismaClient } from "../../../generated/prisma/client";
import type { AntivirusScanner, ObjectStore } from "../../storage/types";

const MAX_PROFILE_PICTURE_BYTES = 2 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateProfilePictureMeta(input: {
  mimeType: string;
  sizeBytes: number;
}): void {
  if (!IMAGE_MIME_TYPES.has(input.mimeType)) {
    throw new Error("Choose a PNG, JPEG, or WebP image.");
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_PROFILE_PICTURE_BYTES) {
    throw new Error("Profile pictures must be 2 MB or smaller.");
  }
}

function assertImage(input: { mimeType: string; body: Buffer }): void {
  validateProfilePictureMeta({
    mimeType: input.mimeType,
    sizeBytes: input.body.byteLength,
  });
}

export async function updateOwnProfilePicture(
  prisma: PrismaClient,
  store: ObjectStore,
  scanner: AntivirusScanner,
  input: { userId: string; mimeType: string; body: Buffer },
): Promise<void> {
  assertImage(input);
  const scanStatus = await scanner.scan(input.body);
  if (scanStatus !== "CLEAN") {
    throw new Error("The profile picture could not be verified as safe.");
  }

  const key = `profile-pictures/${input.userId}/${randomUUID()}`;
  await store.put({
    bucket: "private",
    key,
    body: input.body,
    mimeType: input.mimeType,
  });
  await prisma.user.update({
    where: { id: input.userId },
    data: { avatarKey: key, avatarMimeType: input.mimeType },
  });
}

export async function removeOwnProfilePicture(
  prisma: PrismaClient,
  userId: string,
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { avatarKey: null, avatarMimeType: null },
  });
}
