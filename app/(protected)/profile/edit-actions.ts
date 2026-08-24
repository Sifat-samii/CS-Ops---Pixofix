"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../lib/actions/errors";
import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import {
  requestOwnProfileEdit,
  reviewProfileEditRequest,
  updateOwnProfile,
} from "../../../lib/team/server/profile-edit-request-service";

export type OwnProfileActionState = { error?: string };

export async function requestOwnProfileEditAction(): Promise<OwnProfileActionState> {
  try {
    const user = await requireRole(["CS_EXECUTIVE"]);
    await requestOwnProfileEdit(getPrismaClient(), user.id);
    revalidatePath("/profile");
    revalidatePath("/team/profile");
    return {};
  } catch (error) {
    return { error: actionErrorMessage(error) };
  }
}

export async function updateOwnProfileAction(_previous: OwnProfileActionState, formData: FormData): Promise<OwnProfileActionState> {
  try {
    const user = await requireRole(["CS_EXECUTIVE"]);
    await updateOwnProfile(getPrismaClient(), {
      userId: user.id,
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      location: String(formData.get("location") ?? ""),
      birthDate: String(formData.get("birthDate") ?? ""),
      nationalId: String(formData.get("nationalId") ?? ""),
      emergencyContact: String(formData.get("emergencyContact") ?? ""),
      gender: String(formData.get("gender") ?? ""),
    });
    revalidatePath("/profile");
    revalidatePath("/team/profile");
    return {};
  } catch (error) {
    return { error: actionErrorMessage(error) };
  }
}

export async function reviewProfileEditRequestAction(_previous: OwnProfileActionState, formData: FormData): Promise<OwnProfileActionState> {
  try {
    const user = await requireRole(["ADMIN"]);
    const decision = String(formData.get("decision") ?? "");
    if (decision !== "APPROVED" && decision !== "REJECTED") return { error: "Choose approve or reject." };
    await reviewProfileEditRequest(getPrismaClient(), { actorId: user.id, requestId: String(formData.get("requestId") ?? ""), decision });
    revalidatePath("/team/profile");
    revalidatePath("/profile");
    return {};
  } catch (error) {
    return { error: actionErrorMessage(error) };
  }
}
