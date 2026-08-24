"use server";

import { revalidatePath } from "next/cache";
import { actionErrorMessage } from "../../../lib/actions/errors";

import { requireRole } from "../../../lib/auth/guards";
import { parseAiImport } from "../../../lib/sop/domain/ai-import-parser";
import {
  createProcedure,
  deleteProcedure,
  reorderSteps,
  updateProcedure,
  upsertScenario,
  upsertStep,
} from "../../../lib/sop/server/sop-service";
import { getPrismaClient } from "../../../lib/prisma";
import type { SopStepPriority } from "../../../generated/prisma/client";

export type SopActionState = {
  error?: string;
  success?: string;
  createdId?: string;
  deleted?: boolean;
};

function fail(error: unknown): SopActionState {
  return {
    error: actionErrorMessage(error, "The SOP request could not be completed."),
  };
}

function refreshSop(procedureId?: string): void {
  revalidatePath("/sop");
  if (procedureId) revalidatePath(`/sop/${procedureId}`);
}

function optional(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? "").trim();
  return value || null;
}

function priority(value: FormDataEntryValue | null): SopStepPriority {
  return value === "HIGH" || value === "CRITICAL" ? value : "NORMAL";
}

export async function createProcedureAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const created = await createProcedure(getPrismaClient(), {
      actor,
      code: String(formData.get("code") ?? ""),
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      roleTag: String(formData.get("roleTag") ?? "CS Executive"),
      published: formData.get("published") === "on",
    });
    refreshSop(created.id);
    return { success: "Procedure created.", createdId: created.id };
  } catch (error) {
    return fail(error);
  }
}

export async function updateProcedureAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  const procedureId = String(formData.get("procedureId") ?? "");
  try {
    await updateProcedure(getPrismaClient(), {
      actor,
      procedureId,
      code: String(formData.get("code") ?? ""),
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      roleTag: String(formData.get("roleTag") ?? ""),
      clientTag: optional(formData, "clientTag"),
      categoryTag: optional(formData, "categoryTag"),
      ruleText: String(formData.get("ruleText") ?? ""),
      published: formData.get("published") === "on",
      sortOrder: Number(formData.get("sortOrder") ?? 0),
    });
    refreshSop(procedureId);
    return { success: "Procedure saved." };
  } catch (error) {
    return fail(error);
  }
}

export async function toggleProcedurePublishedAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  const procedureId = String(formData.get("procedureId") ?? "");
  try {
    await updateProcedure(getPrismaClient(), {
      actor,
      procedureId,
      published: formData.get("published") === "true",
    });
    refreshSop(procedureId);
    return { success: "Publication status updated." };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteProcedureAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    await deleteProcedure(getPrismaClient(), {
      actor,
      procedureId: String(formData.get("procedureId") ?? ""),
    });
    refreshSop();
    return { success: "Procedure deleted.", deleted: true };
  } catch (error) {
    return fail(error);
  }
}

export async function upsertScenarioAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  const procedureId = String(formData.get("procedureId") ?? "");
  try {
    await upsertScenario(getPrismaClient(), {
      actor,
      procedureId,
      scenarioId: optional(formData, "scenarioId") ?? undefined,
      name: String(formData.get("name") ?? ""),
    });
    refreshSop(procedureId);
    return { success: "Scenario saved." };
  } catch (error) {
    return fail(error);
  }
}

export async function upsertStepAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  const procedureId = String(formData.get("procedureId") ?? "");
  try {
    await upsertStep(getPrismaClient(), {
      actor,
      scenarioId: String(formData.get("scenarioId") ?? ""),
      stepId: optional(formData, "stepId") ?? undefined,
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      actionItem: String(formData.get("actionItem") ?? ""),
      appPath: optional(formData, "appPath"),
      priority: priority(formData.get("priority")),
    });
    refreshSop(procedureId);
    return { success: "Step saved." };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderStepsAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  const procedureId = String(formData.get("procedureId") ?? "");
  try {
    await reorderSteps(getPrismaClient(), {
      actor,
      scenarioId: String(formData.get("scenarioId") ?? ""),
      stepIds: formData.getAll("stepIds").map(String),
    });
    refreshSop(procedureId);
    return { success: "Step order updated." };
  } catch (error) {
    return fail(error);
  }
}

export async function importProcedureAction(
  _previous: SopActionState,
  formData: FormData,
): Promise<SopActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const parsed = parseAiImport(String(formData.get("raw") ?? ""));
    const prisma = getPrismaClient();
    const created = await createProcedure(prisma, {
      actor,
      code: String(formData.get("code") ?? ""),
      title: parsed.title,
      description: parsed.description,
      roleTag: "CS Executive",
      clientTag: parsed.clientName,
      categoryTag: parsed.category,
    });
    for (const scenarioInput of parsed.scenarios) {
      const scenario = await upsertScenario(prisma, {
        actor,
        procedureId: created.id,
        name: scenarioInput.name,
      });
      for (const step of scenarioInput.steps) {
        await upsertStep(prisma, {
          actor,
          scenarioId: scenario.id,
          ...step,
        });
      }
    }
    refreshSop(created.id);
    return { success: "Imported procedure created.", createdId: created.id };
  } catch (error) {
    return fail(error);
  }
}
