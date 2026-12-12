import { TeamProfileView } from "../../components/team-profile";
import { PageHeader } from "../../components/page-header";
import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { TEAM_ERRORS } from "../../../lib/team/domain/errors";
import { latestOwnProfileEditStatus } from "../../../lib/team/server/profile-edit-request-service";
import { getTeamMember, getTeamProfileStats, type TeamMemberRecord } from "../../../lib/team/server/team-service";

export default async function ExecutiveProfilePage() {
  const user = await requireRole(["CS_EXECUTIVE"]);
  const member = await loadOwnProfile(user.employeeId);
  if (!member) return <MissingOwnProfile />;
  const [stats, ownEditStatus] = await Promise.all([
    getTeamProfileStats(getPrismaClient(), member.id),
    latestOwnProfileEditStatus(getPrismaClient(), member.id),
  ]);
  return (
    <TeamProfileView
      canManage={false}
      canManageAvatar
      member={member}
      ownEditStatus={ownEditStatus}
      ticketsResolved={stats.ticketsResolved}
    />
  );
}

async function loadOwnProfile(employeeId: string): Promise<TeamMemberRecord | null> {
  try { return await getTeamMember(getPrismaClient(), employeeId); }
  catch (error) { if (error instanceof Error && error.message === TEAM_ERRORS.NOT_FOUND) return null; throw error; }
}

function MissingOwnProfile() {
  return (
    <section>
      <PageHeader kicker="My work" title="Profile unavailable" />
      <p className="text-sm text-muted">
        Your profile could not be loaded. Sign out and try again, or ask an Admin.
      </p>
    </section>
  );
}
