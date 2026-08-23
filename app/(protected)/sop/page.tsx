import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { listProcedures } from "../../../lib/sop/server/sop-service";
import { SopLibrary } from "../../components/sop-library";

export default async function SopPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const actor = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const { q = "" } = await searchParams;
  const rows = await listProcedures(getPrismaClient(), {
    search: q,
    publishedOnly: actor.role !== "ADMIN",
  });
  return (
    <SopLibrary
      isAdmin={actor.role === "ADMIN"}
      rows={rows.map((row) => ({
        id: row.id,
        code: row.code,
        title: row.title,
        description: row.description,
        roleTag: row.roleTag,
        categoryTag: row.categoryTag,
        clientTag: row.clientTag,
        published: row.published,
        scenarioCount: row.scenarios.length,
        stepCount: row.scenarios.reduce((total, scenario) => total + scenario.steps.length, 0),
      }))}
      search={q}
    />
  );
}
