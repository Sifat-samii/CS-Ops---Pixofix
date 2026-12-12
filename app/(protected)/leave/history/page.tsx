import { LeaveHistory } from "../../../components/leave-history";
import { requireRole } from "../../../../lib/auth/guards";
import { loadWorkingCalendar } from "../../../../lib/hr/working-calendar";
import { getPrismaClient } from "../../../../lib/prisma";
import { listLeaveHistory } from "../../../../lib/leave/server/leave-service";

export default async function LeaveHistoryPage() {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const prisma = getPrismaClient();
  const [rows, calendar] = await Promise.all([
    listLeaveHistory(prisma, {
      userId: user.role === "ADMIN" ? undefined : user.id,
    }),
    loadWorkingCalendar(prisma),
  ]);
  return (
    <LeaveHistory
      companyHolidayDates={[...calendar.companyHolidayDates]}
      rows={rows}
      workingWeeklyHolidayDates={[...calendar.weeklyHolidayWorkingDates]}
    />
  );
}
