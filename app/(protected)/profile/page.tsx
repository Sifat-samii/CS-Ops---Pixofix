import { TeamProfileView } from "../../components/team-profile";
import { PageHeader } from "../../components/page-header";
import { requireUser } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { TEAM_ERRORS } from "../../../lib/team/domain/errors";
import { getTeamMember, getTeamProfileStats, type TeamMemberRecord } from "../../../lib/team/server/team-service";
import { getOwnProfileEditRequest } from "../../../lib/team/server/profile-edit-request-service";

export default async function ExecutiveProfilePage() {
  const user = await requireUser();
  const member = await loadOwnProfile(user.employeeId);
  if (!member) return <MissingOwnProfile />;
  const [stats, editRequest] = await Promise.all([
    getTeamProfileStats(getPrismaClient(), member.id),
    getOwnProfileEditRequest(getPrismaClient(), member.id),
  ]);
  return <TeamProfileView canManage={false} canManageAvatar ownEditStatus={editRequest?.status ?? null} member={member} ticketsResolved={stats.ticketsResolved} />;
}

async function loadOwnProfile(employeeId: string): Promise<TeamMemberRecord | null> {
  try { return await getTeamMember(getPrismaClient(), employeeId); }
  catch (error) { if (error instanceof Error && error.message === TEAM_ERRORS.NOT_FOUND) return null; throw error; }
}

function MissingOwnProfile() { return <section><PageHeader kicker="My work" subtitle="Your profile could not be loaded. Sign out and try again, or ask an Admin." title="Profile unavailable" /></section>; }
