import { RosterHistory } from "../../../components/roster-history";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listRosterHistory } from "../../../../lib/roster/server/roster-service";

export default async function RosterHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; week?: string }>;
}) {
  await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const query = await searchParams;
  const allWeeks = await listRosterHistory(getPrismaClient());
  const requestedMonth = query.month?.trim();
  const selectedMonth = /^\d{4}-\d{2}$/.test(requestedMonth ?? "")
    ? requestedMonth ?? null
    : null;
  const weeks = selectedMonth
    ? allWeeks.filter((week) => week.weekStart.startsWith(selectedMonth))
    : allWeeks;
  const selected = query.week?.trim()
    ? weeks.find((week) => week.id === query.week?.trim()) ?? null
    : weeks[0] ?? null;
  const months = [...new Set(allWeeks.map((week) => week.weekStart.slice(0, 7)))];

  return <RosterHistory months={months} selected={selected} selectedMonth={selectedMonth} weeks={weeks} />;
}
