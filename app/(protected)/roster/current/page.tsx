import { RosterBoard } from "../../../components/roster-board";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { loadRosterBoard } from "../../../../lib/roster/server/roster-service";

export default async function CurrentRosterPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const query = await searchParams;
  const view = query.view === "next" ? "next" : "current";
  const board = await loadRosterBoard(getPrismaClient(), {
    includeDrafts: user.role === "ADMIN",
  });

  return (
    <RosterBoard
      board={board}
      canEdit={user.role === "ADMIN"}
      view={view}
    />
  );
}
