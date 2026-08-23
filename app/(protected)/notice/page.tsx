import { NoticeBoard } from "../../components/notice-board";
import { requireRole } from "../../../lib/auth/guards";
import { listNotices } from "../../../lib/notices/server/notice-service";
import { getPrismaClient } from "../../../lib/prisma";

export default async function NoticePage() {
  const actor = await requireRole(["ADMIN"]);
  const notices = await listNotices(getPrismaClient(), { actor });
  return (
    <NoticeBoard
      notices={notices.map((notice) => ({
        id: notice.id,
        title: notice.title,
        body: notice.body,
        pinned: notice.pinned,
        expiresAt: notice.expiresAt?.toISOString() ?? null,
        expired: notice.expiresAt ? notice.expiresAt <= new Date() : false,
        createdAt: notice.createdAt.toISOString(),
        createdByName: notice.createdBy.name,
      }))}
    />
  );
}
