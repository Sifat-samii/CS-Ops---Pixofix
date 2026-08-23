import type { PrismaClient } from "../../../generated/prisma/client";
import type { AppRole } from "../../auth/authorization";
import { AuthorizationError } from "../../auth/guards";

type Actor = { id: string; role: AppRole };

const noticeInclude = {
  createdBy: { select: { id: true, name: true, employeeId: true } },
} as const;

export async function listActiveNotices(
  prisma: PrismaClient,
  input: { actor: Actor; now?: Date },
) {
  requireReader(input.actor);
  const now = input.now ?? new Date();
  return prisma.notice.findMany({
    where: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    include: noticeInclude,
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
  });
}

export async function listNotices(
  prisma: PrismaClient,
  input: { actor: Actor },
) {
  requireAdmin(input.actor);
  return prisma.notice.findMany({
    include: noticeInclude,
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
  });
}

export async function createNotice(
  prisma: PrismaClient,
  input: {
    actor: Actor;
    title: string;
    body: string;
    pinned?: boolean;
    expiresAt?: Date | null;
  },
) {
  requireAdmin(input.actor);
  return prisma.notice.create({
    data: {
      title: requiredText(input.title, "Add a notice title."),
      body: requiredText(input.body, "Add notice details."),
      pinned: input.pinned ?? false,
      expiresAt: input.expiresAt ?? null,
      createdById: input.actor.id,
    },
    include: noticeInclude,
  });
}

export async function updateNotice(
  prisma: PrismaClient,
  input: {
    actor: Actor;
    noticeId: string;
    title: string;
    body: string;
    pinned: boolean;
    expiresAt?: Date | null;
  },
) {
  requireAdmin(input.actor);
  return prisma.notice.update({
    where: { id: input.noticeId },
    data: {
      title: requiredText(input.title, "Add a notice title."),
      body: requiredText(input.body, "Add notice details."),
      pinned: input.pinned,
      expiresAt: input.expiresAt ?? null,
    },
    include: noticeInclude,
  });
}

export async function deleteNotice(
  prisma: PrismaClient,
  input: { actor: Actor; noticeId: string },
): Promise<void> {
  requireAdmin(input.actor);
  await prisma.notice.delete({ where: { id: input.noticeId } });
}

function requireReader(actor: Actor): void {
  if (actor.role !== "ADMIN" && actor.role !== "CS_EXECUTIVE") {
    throw new AuthorizationError("FORBIDDEN");
  }
}

function requireAdmin(actor: Actor): void {
  if (actor.role !== "ADMIN") throw new AuthorizationError("FORBIDDEN");
}

function requiredText(value: string, message: string): string {
  const text = value.trim();
  if (!text) throw new Error(message);
  return text;
}
