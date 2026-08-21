import { LeaveBalances } from "../../../components/leave-balances";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listLeaveBalances } from "../../../../lib/leave/server/leave-service";

export default async function LeaveBalancesPage() {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const board = await listLeaveBalances(getPrismaClient(), {
    viewerId: user.id,
  });
  return <LeaveBalances board={board} canManage={user.role === "ADMIN"} />;
}
