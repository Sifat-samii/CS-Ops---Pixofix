"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { requireRole } from "../../../lib/auth/guards";
import { markNotificationRead } from "../../../lib/notifications/server/notification-service";
import { getPrismaClient } from "../../../lib/prisma";

export type NotificationActionState = {
  error?: string;
};

export async function markNotificationReadAction(
  _previous: NotificationActionState,
  formData: FormData,
): Promise<NotificationActionState> {
  try {
    const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
    await markNotificationRead(getPrismaClient(), {
      userId: user.id,
      notificationId: String(formData.get("notificationId") ?? ""),
    });
    revalidatePath("/notifications");
    return {};
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        "Could not mark the notification as read.",
      ),
    };
  }
}
