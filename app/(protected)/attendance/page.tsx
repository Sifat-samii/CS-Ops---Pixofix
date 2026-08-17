import { AttendanceBoardView } from "../../components/attendance-board";
import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { getAttendanceBoard } from "../../../lib/attendance/server/attendance-service";

function queryValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value.at(-1) : value;
  return raw?.trim() || undefined;
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
}) {
  await requireRole(["ADMIN"]);
  const query = await searchParams;
  const board = await getAttendanceBoard(getPrismaClient(), {
    workDate: queryValue(query.date),
    from: queryValue(query.from),
    to: queryValue(query.to),
  });
  return <AttendanceBoardView board={board} />;
}
