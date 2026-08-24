import { requireUser } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { getObjectStore } from "../../../lib/storage/factory";

export async function GET(request: Request) {
  const user = await requireUser();
  const requestedUserId = new URL(request.url).searchParams.get("userId")?.trim();
  const userId = requestedUserId && requestedUserId.length <= 64 ? requestedUserId : user.id;
  const picture = await getPrismaClient().user.findUnique({
    where: { id: userId },
    select: { avatarKey: true, avatarMimeType: true, updatedAt: true },
  });
  if (!picture?.avatarKey || !picture.avatarMimeType) {
    return new Response(null, {
      headers: { "Cache-Control": "private, no-cache" },
      status: 404,
    });
  }
  const cacheHeaders = {
    "Cache-Control": "private, no-cache",
    ETag: `"avatar-${picture.updatedAt.getTime()}"`,
  };
  if (request.headers.get("If-None-Match") === cacheHeaders.ETag) {
    return new Response(null, { headers: cacheHeaders, status: 304 });
  }
  const body = await getObjectStore().get({
    bucket: "private",
    key: picture.avatarKey,
  });
  if (!body) {
    return new Response(null, { headers: cacheHeaders, status: 404 });
  }
  return new Response(new Uint8Array(body), {
    headers: {
      ...cacheHeaders,
      "Content-Type": picture.avatarMimeType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
