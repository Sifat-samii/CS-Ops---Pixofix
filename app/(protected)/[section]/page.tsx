import { ComingLater } from "../../components/coming-later";
import { requiredRolesForPath } from "../../../lib/auth/authorization";
import { requireRole } from "../../../lib/auth/guards";

export default async function ProtectedSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const pathname = `/${section}`;
  await requireRole(requiredRolesForPath(pathname));
  return <ComingLater title="Protected workspace" />;
}
