import { redirect } from "next/navigation";

import { requireRole } from "../../../lib/auth/guards";

export default async function LeaveIndexPage() {
  await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  redirect("/leave/requests");
}
