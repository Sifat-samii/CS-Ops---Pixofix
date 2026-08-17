import { ComingLater } from "../../components/coming-later";
import { requiredRolesForPath } from "../../../lib/auth/authorization";
import { requireRole } from "../../../lib/auth/guards";

const TITLES: Record<string, string> = {
  analytics: "Analytics",
  notice: "Notice",
  notifications: "Notifications",
  sop: "SOP",
};

export default async function ProtectedSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const pathname = `/${section}`;
  await requireRole(requiredRolesForPath(pathname));
  return <ComingLater title={TITLES[section] ?? "Protected workspace"} />;
}
