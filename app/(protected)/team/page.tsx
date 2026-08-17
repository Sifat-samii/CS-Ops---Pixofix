import { redirect } from "next/navigation";

import { requireRole } from "../../../lib/auth/guards";

export default async function TeamIndexPage() {
  await requireRole(["ADMIN"]);
  redirect("/team/profile");
}
