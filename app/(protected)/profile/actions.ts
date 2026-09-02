"use server";

import { revalidatePath } from "next/cache";

import { actionErrorMessage } from "../../../lib/actions/errors";
import { requireUser } from "../../../lib/auth/guards";
import { getAntivirusScanner } from "../../../lib/antivirus/factory";
import { getPrismaClient } from "../../../lib/prisma";
import {
  removeOwnProfilePicture,
  updateOwnProfilePicture,
  validateProfilePictureMeta,
} from "../../../lib/profile/server/profile-picture-service";
import { getObjectStore } from "../../../lib/storage/factory";

export type ProfilePictureActionState = { error?: string; updatedAt?: number };

function refreshProfile(): void {
  revalidatePath("/profile");
  revalidatePath("/team/profile");
  revalidatePath("/workspace/support-desk");
}

export async function uploadProfilePictureAction(
  _previous: ProfilePictureActionState,
  formData: FormData,
): Promise<ProfilePictureActionState> {
  try {
    const user = await requireUser();
    const picture = formData.get("picture");
    if (!(picture instanceof File) || picture.size === 0) {
      throw new Error("Choose a profile picture to upload.");
    }
    validateProfilePictureMeta({
      mimeType: picture.type,
      sizeBytes: picture.size,
    });
    await updateOwnProfilePicture(
      getPrismaClient(),
      getObjectStore(),
      getAntivirusScanner(),
      {
        userId: user.id,
        mimeType: picture.type,
        body: Buffer.from(await picture.arrayBuffer()),
      },
    );
    refreshProfile();
    return { updatedAt: Date.now() };
  } catch (error) {
    return { error: actionErrorMessage(error) };
  }
}

export async function removeProfilePictureAction(_formData: FormData): Promise<void> {
  const user = await requireUser();
  void _formData;
  await removeOwnProfilePicture(getPrismaClient(), user.id);
  refreshProfile();
}
