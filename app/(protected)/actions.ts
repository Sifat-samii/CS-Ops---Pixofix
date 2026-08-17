"use server";

import { signOut } from "../../auth";
import { requireUser } from "../../lib/auth/guards";

export async function logoutAction(): Promise<void> {
  await requireUser();
  await signOut({ redirectTo: "/login" });
}
