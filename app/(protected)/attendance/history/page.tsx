import { AttendanceRecord } from "../../../components/attendance-record";
import { requireRole } from "../../../../lib/auth/guards";
import { getMonthlyAttendanceRecord } from "../../../../lib/attendance/server/attendance-service";
import { getPrismaClient } from "../../../../lib/prisma";

export default async function AttendanceHistoryPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  await requireRole(["ADMIN"]);
  const month = (await searchParams).month;
  const record = await getMonthlyAttendanceRecord(getPrismaClient(), { month: typeof month === "string" ? month : undefined });
  return <AttendanceRecord record={record} />;
}