import { notFound } from "next/navigation";

import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { getProcedure } from "../../../../lib/sop/server/sop-service";
import { SopEditor, type SopEditorProcedure } from "../../../components/sop-editor";
import { SopWizard } from "../../../components/sop-wizard";

export default async function SopProcedurePage({
  params,
  searchParams,
}: {
  params: Promise<{ procedureId: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const actor = await requireRole(["ADMIN", "CS_EXECUTIVE"]);
  const [{ procedureId }, query] = await Promise.all([params, searchParams]);
  let procedure;
  try {
    procedure = await getProcedure(getPrismaClient(), procedureId, {
      publishedOnly: actor.role !== "ADMIN",
    });
  } catch {
    notFound();
  }
  const view: SopEditorProcedure = {
    id: procedure.id,
    code: procedure.code,
    title: procedure.title,
    description: procedure.description,
    roleTag: procedure.roleTag,
    clientTag: procedure.clientTag,
    categoryTag: procedure.categoryTag,
    ruleText: procedure.ruleText,
    published: procedure.published,
    sortOrder: procedure.sortOrder,
    scenarios: procedure.scenarios.map((scenario) => ({
      id: scenario.id,
      name: scenario.name,
      steps: scenario.steps.map((step) => ({
        id: step.id,
        title: step.title,
        description: step.description,
        actionItem: step.actionItem,
        appPath: step.appPath,
        priority: step.priority,
      })),
    })),
  };
  if (actor.role === "ADMIN" && query.edit === "1") {
    return <SopEditor procedure={view} />;
  }
  return <SopWizard canEdit={actor.role === "ADMIN"} procedure={view} />;
}
