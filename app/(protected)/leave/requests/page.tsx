import { LeaveRequests } from "../../../components/leave-requests";
import { requireRole } from "../../../../lib/auth/guards";
import { loadWorkingCalendar } from "../../../../lib/hr/working-calendar";
import { getPrismaClient } from "../../../../lib/prisma";
import {
  isLeaveReviewFilter,
  type LeaveReviewFilter,
} from "../../../../lib/leave/domain/display";
import {
  listLeaveReviews,
  listMyLeaveRequests,
} from "../../../../lib/leave/server/leave-service";

export default async function LeaveRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const query = await searchParams;
  const statusRaw = Array.isArray(query.status)
    ? query.status.at(-1)
    : query.status;
  const raw = statusRaw?.trim() ?? "";
  const filter: LeaveReviewFilter = isLeaveReviewFilter(raw) ? raw : "all";
  const prisma = getPrismaClient();
  const isAdmin = user.role === "ADMIN";
  const [inbox, mine, calendar] = await Promise.all([
    isAdmin ? listLeaveReviews(prisma) : Promise.resolve([]),
    isAdmin ? Promise.resolve([]) : listMyLeaveRequests(prisma, user.id),
    loadWorkingCalendar(prisma),
  ]);

  return (
    <LeaveRequests
      companyHolidayDates={[...calendar.companyHolidayDates]}
      workingWeeklyHolidayDates={[...calendar.weeklyHolidayWorkingDates]}
      filter={filter}
      inbox={inbox}
      isAdmin={isAdmin}
      mine={mine}
    />
  );
}
