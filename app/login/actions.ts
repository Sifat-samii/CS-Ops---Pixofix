"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";

import { signIn } from "../../auth";
import { postLoginPath } from "../../lib/auth/authorization";
import { INVALID_CREDENTIALS_MESSAGE } from "../../lib/auth/credentials";
import { loginSchema } from "../../lib/auth/validation";
import { getPrismaClient } from "../../lib/prisma";

export type LoginActionState = {
  message?: string;
  fields?: {
    employeeId?: string[];
    password?: string[];
  };
};

export async function loginAction(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    employeeId: formData.get("employeeId"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fields: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await signIn("credentials", {
      ...parsed.data,
      redirect: false,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { message: INVALID_CREDENTIALS_MESSAGE };
    }
    throw error;
  }

  const user = await getPrismaClient().user.findUnique({
    where: { employeeId: parsed.data.employeeId },
    select: { mustChangePassword: true },
  });
  redirect(postLoginPath(Boolean(user?.mustChangePassword)));
}
