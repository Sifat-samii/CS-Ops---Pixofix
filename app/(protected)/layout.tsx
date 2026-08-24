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
  const [
    clockMenu,
    openAvailability,
    initialPresence,
    timeZoneResult,
    messagesUnreadCount,
    notificationsUnreadCount,
  ] = await Promise.all([
    getClockMenuState(prisma, { userId: user.id }),
    getOpenAvailability(prisma, user.id),
    listPresenceStatuses(prisma),
    listClientTimeZones(prisma).then(
      (timeZones) => ({ timeZones, error: undefined }),
      () => ({
        timeZones: [] as ClientTimeZoneSource[],
        error: "Could not load client time zones.",
      }),
    ),
    unreadCount(prisma, { actor: user }).catch(() => 0),
    unreadNotificationCount(prisma, user.id).catch(() => 0),
  ]);
  return (
    <PresenceProvider initialStatuses={initialPresence}>
      <AppShell
        availabilityStatus={openAvailability?.status ?? null}
        clockMenu={clockMenu}
        messagesUnreadCount={messagesUnreadCount}
        notificationsUnreadCount={notificationsUnreadCount}
        timeZones={timeZoneResult.timeZones}
        timeZonesError={timeZoneResult.error}
        user={user}
      >
        {children}
      </AppShell>
    </PresenceProvider>
  );
}
