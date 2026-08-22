import { parseDateKey } from "../../hr/calendar";
import { createWorkingCalendar } from "../../hr/working-calendar";
import type { LeaveRequestStatus, LeaveType } from "./errors";

export const LEAVE_REVIEW_FILTERS = [
  "all",
  "pending",
  "approved",
  "rejected",
] as const;
export type LeaveReviewFilter = (typeof LEAVE_REVIEW_FILTERS)[number];

export function leaveDisplayId(id: string): string {
  const compact = id.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase();
  return `LV-${compact.padStart(4, "0")}`;
}

export function leaveDayCount(
  startDate: string,
  endDate: string,
  skipDates: ReadonlySet<string> = new Set(),
  workingWeeklyDates: ReadonlySet<string> = new Set(),
): number {
  return createWorkingCalendar({
    companyHolidayDates: skipDates,
    weeklyHolidayWorkingDates: workingWeeklyDates,
  }).workDateKeys(parseDateKey(startDate), parseDateKey(endDate)).length;
}

export function isLeaveReviewFilter(
  value: string,
): value is LeaveReviewFilter {
  return (LEAVE_REVIEW_FILTERS as readonly string[]).includes(value);
}

export function matchesLeaveReviewFilter(
  status: LeaveRequestStatus,
  filter: LeaveReviewFilter,
): boolean {
  if (filter === "all") {
    return status === "PENDING" || status === "APPROVED" || status === "REJECTED";
  }
  if (filter === "pending") return status === "PENDING";
  if (filter === "approved") return status === "APPROVED";
  return status === "REJECTED";
}

export function leaveHistoryStatusLabel(status: LeaveRequestStatus): string {
  if (status === "APPROVED") {
    return "Completed";
  }
  if (status === "PENDING") {
    return "Pending";
  }
  if (status === "REJECTED") {
    return "Rejected";
  }
  return "Cancelled";
}

export const LEAVE_BALANCE_TYPES = ["CASUAL", "SICK", "UNPAID", "EARLY"] as const;
export type LeaveBalanceType = (typeof LEAVE_BALANCE_TYPES)[number];

export function isLeaveBalanceType(value: LeaveType): value is LeaveBalanceType {
  return (LEAVE_BALANCE_TYPES as readonly string[]).includes(value);
}
