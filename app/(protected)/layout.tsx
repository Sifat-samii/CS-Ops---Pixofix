import type { ReactNode } from "react";

import { AppShell } from "../components/app-shell";
import { PresenceProvider } from "../components/presence-provider";
import { requireUser } from "../../lib/auth/guards";
import { getOpenAvailability } from "../../lib/availability/server/availability-service";
import { getPrismaClient } from "../../lib/prisma";
import { getClockMenuState } from "../../lib/attendance/server/attendance-service";
import type { ClientTimeZoneSource } from "../../lib/clients/domain/time-zones";
import { listClientTimeZones } from "../../lib/clients/server/client-service";
import { unreadCount } from "../../lib/messages/server/message-service";
import { unreadNotificationCount } from "../../lib/notifications/server/notification-service";
import { listPresenceStatuses } from "../../lib/presence/server/presence-service";

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const prisma = getPrismaClient();
  const [clockMenu, openAvailability, initialPresence] = await Promise.all([
    getClockMenuState(prisma, { userId: user.id }),
    getOpenAvailability(prisma, user.id),
    listPresenceStatuses(prisma),
  ]);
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
  let notificationsUnreadCount = 0;
  try {
    notificationsUnreadCount = await unreadNotificationCount(prisma, user.id);
  } catch {
    notificationsUnreadCount = 0;
  }
  return (
    <PresenceProvider initialStatuses={initialPresence}>
      <AppShell
        availabilityStatus={openAvailability?.status ?? null}
        clockMenu={clockMenu}
        messagesUnreadCount={messagesUnreadCount}
        notificationsUnreadCount={notificationsUnreadCount}
        timeZones={timeZones}
        timeZonesError={timeZonesError}
        user={user}
      >
        {children}
      </AppShell>
    </PresenceProvider>
  );
}
