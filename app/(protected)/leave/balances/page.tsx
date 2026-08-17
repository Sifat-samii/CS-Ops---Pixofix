import { LeaveBalances } from "../../../components/leave-balances";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listLeaveBalances } from "../../../../lib/leave/server/leave-service";

export default async function LeaveBalancesPage() {
  await requireRole(["ADMIN"]);
  const board = await listLeaveBalances(getPrismaClient());
  return <LeaveBalances board={board} />;
}
