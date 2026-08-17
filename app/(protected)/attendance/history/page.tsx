import { AttendanceHistory } from "../../../components/attendance-history";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listAttendanceHistory } from "../../../../lib/attendance/server/attendance-service";

export default async function AttendanceHistoryPage() {
  await requireRole(["ADMIN"]);
  const days = await listAttendanceHistory(getPrismaClient());
  return <AttendanceHistory days={days} />;
}
