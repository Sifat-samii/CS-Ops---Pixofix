"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { requireRole } from "../../../lib/auth/guards";
import {
  createNotice,
  deleteNotice,
  updateNotice,
} from "../../../lib/notices/server/notice-service";
import { getPrismaClient } from "../../../lib/prisma";

export type NoticeActionState = { error?: string; success?: string };

export async function createNoticeAction(
  _previous: NoticeActionState,
  formData: FormData,
): Promise<NoticeActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    await createNotice(getPrismaClient(), {
      actor,
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      pinned: formData.get("pinned") === "on",
      expiresAt: expiryFromForm(formData),
    });
    refreshNotices();
    return { success: "Notice published." };
  } catch (error) {
    return fail(error);
  }
}

export async function updateNoticeAction(
  _previous: NoticeActionState,
  formData: FormData,
): Promise<NoticeActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    await updateNotice(getPrismaClient(), {
      actor,
      noticeId: String(formData.get("noticeId") ?? ""),
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      pinned: formData.get("pinned") === "on",
      expiresAt: expiryFromForm(formData),
    });
    refreshNotices();
    return { success: "Notice updated." };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteNoticeAction(
  _previous: NoticeActionState,
  formData: FormData,
): Promise<NoticeActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    await deleteNotice(getPrismaClient(), {
      actor,
      noticeId: String(formData.get("noticeId") ?? ""),
    });
    refreshNotices();
    return { success: "Notice deleted." };
  } catch (error) {
    return fail(error);
  }
}

function expiryFromForm(formData: FormData): Date | null {
  const raw = String(formData.get("expiresAt") ?? "").trim();
  if (!raw) return null;
  const value = new Date(raw);
  if (Number.isNaN(value.getTime())) throw new Error("Add a valid expiry date and time.");
  return value;
}

function refreshNotices(): void {
  revalidatePath("/notice");
  revalidatePath("/workspace/support-desk");
}

function fail(error: unknown): NoticeActionState {
  return {
    error: actionErrorMessage(
      error,
      "The notice request could not be completed.",
    ),
  };
}
