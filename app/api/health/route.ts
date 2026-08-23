import { NextResponse } from "next/server";

import { watchExpiryAgeHours } from "../../../lib/gmail/watch";
import { getPrismaClient } from "../../../lib/prisma";

export async function GET() {
  const checks = {
    app: "ok",
    database: "unknown",
    ai: "degraded",
    gmail: [] as Array<{
      address: string;
      watchExpiry: string | null;
      watchAgeHours: number | null;
    }>,
  };

  try {
    await getPrismaClient().$queryRaw`SELECT 1`;
    checks.database = "ok";
  } catch {
    checks.database = "error";
  }

  try {
    const response = await fetch(
      `${process.env.OLLAMA_URL ?? "http://127.0.0.1:11434"}/api/tags`,
      { signal: AbortSignal.timeout(750) },
    );
    checks.ai = response.ok ? "ok" : "degraded";
  } catch {
    checks.ai = "degraded";
  }

  try {
    const now = new Date();
    const mailboxes = await getPrismaClient().emailMailbox.findMany({
      include: { cursor: true },
      orderBy: { address: "asc" },
    });
    checks.gmail = mailboxes.map((mailbox) => ({
      address: mailbox.address,
      watchExpiry: mailbox.cursor?.watchExpiry?.toISOString() ?? null,
      watchAgeHours: watchExpiryAgeHours(
        mailbox.cursor?.watchExpiry ?? null,
        now,
      ),
    }));
  } catch {
    checks.gmail = [];
  }

  const ready = checks.database === "ok";
  return NextResponse.json(
    { ready, checks },
    { status: ready ? 200 : 503 },
  );
}
