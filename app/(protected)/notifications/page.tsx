import Link from "next/link";

import { requireRole } from "../../../lib/auth/guards";
import { listNotifications } from "../../../lib/notifications/server/notification-service";
import { getPrismaClient } from "../../../lib/prisma";
import { PageHeader } from "../../components/page-header";
import { MarkNotificationReadButton } from "./mark-read-button";

export default async function NotificationsPage() {
  const user = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const notifications = await listNotifications(getPrismaClient(), user.id);

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        kicker="TUUO CS Ops"
        subtitle="In-app alerts for assignments, customer replies, and SLA breaches."
        title="Notifications"
        titleId="page-title"
      />
      {notifications.length === 0 ? (
        <div className="ui-panel-dashed">
          <p className="text-sm text-muted">No notifications yet.</p>
        </div>
      ) : (
        <ul className="ui-panel divide-y divide-border overflow-hidden p-0">
          {notifications.map((notification) => (
            <li
              className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between ${
                notification.readAt ? "opacity-70" : ""
              }`}
              key={notification.id}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-text-primary">
                  {notification.title}
                </p>
                <p className="mt-0.5 text-sm text-muted">{notification.body}</p>
                <p className="mt-1 text-xs text-muted">
                  {notification.createdAt.toLocaleString("en-GB", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
                {notification.ticketId ? (
                  <Link
                    className="mt-2 inline-block text-sm text-accent hover:underline"
                    href={`/workspace/tickets/${notification.ticketId}`}
                  >
                    Open ticket
                  </Link>
                ) : null}
              </div>
              {!notification.readAt ? (
                <MarkNotificationReadButton notificationId={notification.id} />
              ) : (
                <span className="shrink-0 text-xs text-muted">Read</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
