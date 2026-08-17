import { redirect } from "next/navigation";

import { requireRole } from "../../../lib/auth/guards";

export default async function RosterIndexPage() {
  await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  redirect("/roster/current");
}
