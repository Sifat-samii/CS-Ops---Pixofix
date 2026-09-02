import { AssignmentBoardView } from "../../../components/assignment-board";
import { PageHeader } from "../../../components/page-header";
import { requiredRolesForPath } from "../../../../lib/auth/authorization";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { parseAssignmentShiftFilter } from "../../../../lib/tickets/domain/assignment-shift";
import { listAssignmentBoard } from "../../../../lib/tickets/server/assignment-board";

export default async function AssignmentPage({
  searchParams,
}: {
  searchParams: Promise<{ shift?: string }>;
}) {
  const pathname = "/workspace/assignment";
  await requireRole(requiredRolesForPath(pathname));
  const query = await searchParams;
  const shift = parseAssignmentShiftFilter(query.shift);
  const board = await listAssignmentBoard(getPrismaClient(), { shift });

  return (
    <>
      <PageHeader kicker="Workspace" title="Assignment" />
      <AssignmentBoardView
        agents={board.columns
          .filter((column) => column.active)
          .map((column) => ({ id: column.userId, name: column.name }))}
        board={board}
        shift={shift}
      />
    </>
  );
}
