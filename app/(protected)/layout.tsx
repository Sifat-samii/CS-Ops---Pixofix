import type { ReactNode } from "react";

import { AppShell } from "../components/app-shell";
import { requireUser } from "../../lib/auth/guards";
import { getPrismaClient } from "../../lib/prisma";
import { getClockMenuState } from "../../lib/attendance/server/attendance-service";
import type { ClientTimeZoneSource } from "../../lib/clients/domain/time-zones";
import { listClientTimeZones } from "../../lib/clients/server/client-service";
import { unreadCount } from "../../lib/messages/server/message-service";

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const prisma = getPrismaClient();
  const clockMenu = await getClockMenuState(prisma, {
    userId: user.id,
  });
  let timeZones: ClientTimeZoneSource[] = [];
  let timeZonesError: string | undefined;
  try {
    timeZones = await listClientTimeZones(prisma);
  } catch {
    timeZonesError = "Could not load client time zones.";
  }
  let messagesUnreadCount = 0;
  try {
    messagesUnreadCount = await unreadCount(prisma, { actor: user });
  } catch {
    messagesUnreadCount = 0;
  }
  return (
    <AppShell
      clockMenu={clockMenu}
      messagesUnreadCount={messagesUnreadCount}
      timeZones={timeZones}
      timeZonesError={timeZonesError}
      user={user}
    >
      {children}
    </AppShell>
  );
}
