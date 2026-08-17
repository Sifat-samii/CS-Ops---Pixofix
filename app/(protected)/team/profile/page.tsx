import { TeamDirectory } from "../../../components/team-directory";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listTeamMembers } from "../../../../lib/team/server/team-service";

export default async function TeamProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const query = await searchParams;
  const search = query.q?.trim() ?? "";
  const members = await listTeamMembers(getPrismaClient(), {
    search: search || undefined,
  });

  return <TeamDirectory members={members} search={search} />;
}
