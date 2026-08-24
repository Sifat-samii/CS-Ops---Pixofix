import { requireRole } from "../../../lib/auth/guards";
import { listNotifications } from "../../../lib/notifications/server/notification-service";
import { getPrismaClient } from "../../../lib/prisma";
import { PageHeader } from "../../components/page-header";
import { NotificationsCenter } from "./notifications-center";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ notification?: string | string[] }>;
}) {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const notifications = await listNotifications(getPrismaClient(), user.id);
  const selected = (await searchParams).notification;
  const focusedNotificationId = typeof selected === "string" && notifications.some((notification) => notification.id === selected) ? selected : undefined;

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        kicker="TUUO CS Ops"
        subtitle="A searchable record of assignments, customer replies, handovers, mentions, and operational alerts."
        title="Notifications"
        titleId="page-title"
      />
      <NotificationsCenter focusedNotificationId={focusedNotificationId} notifications={notifications.map((notification) => ({
        ...notification,
        createdAt: notification.createdAt.toISOString(),
        readAt: notification.readAt?.toISOString() ?? null,
      }))} />
    </section>
  );
}