import { NextResponse } from "next/server";

import { getPrismaClient } from "../../../lib/prisma";

export async function GET() {
  const checks = {
    app: "ok",
    database: "unknown",
    ai: "degraded",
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

  const ready = checks.database === "ok";
  return NextResponse.json(
    { ready, checks },
    { status: ready ? 200 : 503 },
  );
}
