"use server";

import { redirect } from "next/navigation";

import { updateSession } from "../../auth";
import { requireUser } from "../../lib/auth/guards";
import {
  changePassword,
  type PasswordChangeResult,
} from "../../lib/auth/password";
import { getPrismaClient } from "../../lib/prisma";

export async function changePasswordAction(
  _previousState: PasswordChangeResult | undefined,
  formData: FormData,
): Promise<PasswordChangeResult> {
  const user = await requireUser({ allowPasswordChange: true });
  const result = await changePassword(
    getPrismaClient(),
    user.id,
    {
      currentPassword: String(formData.get("currentPassword") ?? ""),
      newPassword: String(formData.get("newPassword") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    },
    user.sessionId,
  );
  if (!result.ok) {
    return result;
  }

  await updateSession({ user: { mustChangePassword: false } });
  redirect("/workspace/support-desk");
}
