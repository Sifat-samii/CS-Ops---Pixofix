import { redirect } from "next/navigation";

import { requireRole } from "../../../../../lib/auth/guards";

export default async function TeamMemberPage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  await requireRole(["ADMIN"]);
  const { employeeId } = await params;
  redirect(`/team/profile?member=${encodeURIComponent(employeeId)}`);
}