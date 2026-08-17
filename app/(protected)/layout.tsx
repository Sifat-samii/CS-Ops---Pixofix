import type { ReactNode } from "react";

import { AppShell } from "../components/app-shell";
import { requireUser } from "../../lib/auth/guards";
import { getPrismaClient } from "../../lib/prisma";
import { getClockMenuState } from "../../lib/attendance/server/attendance-service";

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const clockMenu = await getClockMenuState(getPrismaClient(), {
    userId: user.id,
  });
  return (
    <AppShell clockMenu={clockMenu} user={user}>
      {children}
    </AppShell>
  );
}
