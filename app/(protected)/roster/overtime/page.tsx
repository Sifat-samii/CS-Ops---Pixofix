import { OvertimeBoard } from "../../../components/overtime-board";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listOvertimeBoard } from "../../../../lib/overtime/server/overtime-service";

export default async function RosterOvertimePage() {
  await requireRole(["ADMIN"]);
  const board = await listOvertimeBoard(getPrismaClient());
  return <OvertimeBoard board={board} />;
}
