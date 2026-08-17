import { RosterHistory } from "../../../components/roster-history";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listRosterHistory } from "../../../../lib/roster/server/roster-service";

export default async function RosterHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const query = await searchParams;
  const weeks = await listRosterHistory(getPrismaClient());
  const selected =
    weeks.find((week) => week.id === query.week?.trim()) ?? null;

  return <RosterHistory selected={selected} weeks={weeks} />;
}
