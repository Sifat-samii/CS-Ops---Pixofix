import Link from "next/link";

import { TeamProfileView } from "../../../../components/team-profile";
import { PageHeader } from "../../../../components/page-header";
import { requireRole } from "../../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../../lib/prisma";
import { TEAM_ERRORS } from "../../../../../lib/team/domain/errors";
import { getTeamMember, getTeamProfileStats, type TeamMemberRecord } from "../../../../../lib/team/server/team-service";

export default async function TeamMemberPage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  await requireRole(["ADMIN"]);
  const { employeeId } = await params;
  const member = await loadMember(employeeId);
  if (!member) {
    return <MissingMember />;
  }
  const stats = await getTeamProfileStats(getPrismaClient(), member.id);
  return (
    <TeamProfileView
      member={member}
      ticketsResolved={stats.ticketsResolved}
    />
  );
}

async function loadMember(employeeId: string): Promise<TeamMemberRecord | null> {
  try {
    return await getTeamMember(getPrismaClient(), employeeId);
  } catch (error) {
    if (error instanceof Error && error.message === TEAM_ERRORS.NOT_FOUND) {
      return null;
    }
    throw error;
  }
}

function MissingMember() {
  return (
    <section>
      <PageHeader
        kicker="Team"
        subtitle="This team member could not be found."
        title="Team member unavailable"
      />
      <Link
        className="ui-btn ui-btn-primary px-4 py-2.5"
        href="/team/profile"
      >
        Back to team profile
      </Link>
    </section>
  );
}
