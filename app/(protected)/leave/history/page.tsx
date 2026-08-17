import { LeaveHistory } from "../../../components/leave-history";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import {
  listCompanyHolidayDateKeys,
  listLeaveHistory,
} from "../../../../lib/leave/server/leave-service";

export default async function LeaveHistoryPage() {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const prisma = getPrismaClient();
  const [rows, companyHolidayDates] = await Promise.all([
    listLeaveHistory(prisma, {
      userId: user.role === "ADMIN" ? undefined : user.id,
    }),
    listCompanyHolidayDateKeys(prisma),
  ]);
  return <LeaveHistory companyHolidayDates={companyHolidayDates} rows={rows} />;
}
