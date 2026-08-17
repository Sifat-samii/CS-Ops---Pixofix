import { TeamUserManagement } from "../../../components/team-user-management";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listTeamMembers } from "../../../../lib/team/server/team-service";

export default async function UserManagementPage() {
  const actor = await requireRole(["ADMIN"]);
  const members = await listTeamMembers(getPrismaClient());
  const activeAdminCount = members.filter(
    (member) => member.role === "ADMIN" && member.accountStatus === "ACTIVE",
  ).length;

  return (
    <TeamUserManagement
      activeAdminCount={activeAdminCount}
      actorId={actor.id}
      members={members}
    />
  );
}
