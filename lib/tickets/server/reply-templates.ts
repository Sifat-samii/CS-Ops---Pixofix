import type { PrismaClient } from "../../../generated/prisma/client";

export const DEFAULT_REPLY_TEMPLATES = [
  {
    id: "tpl_files_received",
    title: "Files received",
    body: "Well noted. We have received the files.",
    sortOrder: 0,
  },
  {
    id: "tpl_revision_in_progress",
    title: "Revision in progress",
    body: "Thank you. We are working on the revision and will update you shortly.",
    sortOrder: 1,
  },
  {
    id: "tpl_awaiting_approval",
    title: "Awaiting approval",
    body: "The files are ready for your review. Please let us know if you approve or have further feedback.",
    sortOrder: 2,
  },
  {
    id: "tpl_files_needed",
    title: "Files needed",
    body: "Please share the files (or the Dropbox / Drive / WeTransfer link) so we can proceed.",
    sortOrder: 3,
  },
] as const;

export async function ensureDefaultReplyTemplates(prisma: PrismaClient) {
  await prisma.replyTemplate.createMany({
    data: DEFAULT_REPLY_TEMPLATES.map((template) => ({
      id: template.id,
      title: template.title,
      body: template.body,
      sortOrder: template.sortOrder,
    })),
    skipDuplicates: true,
  });
}

export async function listReplyTemplates(
  prisma: PrismaClient,
  mailboxId: string,
) {
  await ensureDefaultReplyTemplates(prisma);
  return prisma.replyTemplate.findMany({
    where: {
      OR: [{ mailboxId: null }, { mailboxId }],
    },
    orderBy: { sortOrder: "asc" },
  });
}
