import { LeaveRequests } from "../../../components/leave-requests";
import { requireRole } from "../../../../lib/auth/guards";
import { loadWorkingCalendar } from "../../../../lib/hr/working-calendar";
import { getPrismaClient } from "../../../../lib/prisma";
import {
  isLeaveReviewFilter,
  type LeaveReviewFilter,
} from "../../../../lib/leave/domain/display";
import { isLeaveRequestType, type LeaveType } from "../../../../lib/leave/domain/errors";
import {
  listLeaveReviews,
  listMyLeaveRequests,
} from "../../../../lib/leave/server/leave-service";

export default async function LeaveRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[]; type?: string | string[]; from?: string | string[]; to?: string | string[] }>;
}) {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const query = await searchParams;
  const statusRaw = Array.isArray(query.status)
    ? query.status.at(-1)
    : query.status;
  const raw = statusRaw?.trim() ?? "";
  const filter: LeaveReviewFilter = isLeaveReviewFilter(raw) ? raw : "all";
  const typeRaw = Array.isArray(query.type) ? query.type.at(-1) : query.type;
  const typeCandidate = typeRaw?.trim() ?? "";
  const leaveType: LeaveType | "all" = isLeaveRequestType(typeCandidate) ? typeCandidate : "all";
  const dateFrom = queryValue(query.from);
  const dateTo = queryValue(query.to);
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
      dateFrom={dateFrom}
      dateTo={dateTo}
      workingWeeklyHolidayDates={[...calendar.weeklyHolidayWorkingDates]}
      filter={filter}
      inbox={inbox}
      isAdmin={isAdmin}
      leaveType={leaveType}
      mine={mine}
    />
  );
}

function queryValue(value: string | string[] | undefined): string {
  const candidate = (Array.isArray(value) ? value.at(-1) : value)?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(candidate) ? candidate : "";
}
