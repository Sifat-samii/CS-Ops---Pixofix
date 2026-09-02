"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actionErrorMessage } from "../../../lib/actions/errors";
import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import {
  createTicketView,
  deleteTicketView,
  reorderTicketViews,
  updateTicketView,
} from "../../../lib/tickets/server/view-service";
import {
  parseTicketViewConditions,
  parseTicketViewSort,
  slugFromViewName,
  type TicketViewSort,
} from "../../../lib/tickets/domain/views";

export type TicketViewActionState = {
  error?: string;
  success?: string;
};

const customViewIdSchema = z.string().trim().min(1);

const createSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional(),
  adminOnly: z.boolean(),
});

const updateSchema = z.object({
  id: customViewIdSchema,
  name: z.string().trim().min(1),
  description: z.string().optional(),
  adminOnly: z.boolean(),
});

const deleteSchema = z.object({
  id: customViewIdSchema,
});

const reorderSchema = z.object({
  idsInOrder: z.array(customViewIdSchema).min(1),
});

export async function createTicketViewAction(
  _previous: TicketViewActionState,
  formData: FormData,
): Promise<TicketViewActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const parsed = createSchema.safeParse({
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      adminOnly: String(formData.get("adminOnly") ?? "") === "true",
    });
    if (!parsed.success) {
      return { error: "Provide valid ticket view details." };
    }
    const slug = slugFromViewName(parsed.data.name);
    if (!slug) {
      return { error: "Use letters or numbers in the view name." };
    }
    const conditions = parseTicketViewConditions(
      parseJsonField(formData.get("conditions"), "Use valid ticket view conditions."),
    );
    const sort = parseSortField(formData.get("sort"));
    await createTicketView(getPrismaClient(), {
      actor,
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      conditions,
      sort,
      adminOnly: parsed.data.adminOnly,
    });
    revalidatePath("/workspace/tickets");
    return { success: "Ticket view created." };
  } catch (error) {
    return fail(error);
  }
}

export async function updateTicketViewAction(
  _previous: TicketViewActionState,
  formData: FormData,
): Promise<TicketViewActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const parsed = updateSchema.safeParse({
      id: String(formData.get("id") ?? ""),
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      adminOnly: String(formData.get("adminOnly") ?? "") === "true",
    });
    if (!parsed.success) {
      return { error: "Provide valid ticket view details." };
    }
    assertCustomViewId(parsed.data.id);
    const conditions = parseTicketViewConditions(
      parseJsonField(formData.get("conditions"), "Use valid ticket view conditions."),
    );
    const sort = parseSortField(formData.get("sort"));
    await updateTicketView(getPrismaClient(), {
      actor,
      id: parsed.data.id,
      name: parsed.data.name,
      description: parsed.data.description,
      conditions,
      sort,
      adminOnly: parsed.data.adminOnly,
    });
    revalidatePath("/workspace/tickets");
    return { success: "Ticket view updated." };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteTicketViewAction(
  _previous: TicketViewActionState,
  formData: FormData,
): Promise<TicketViewActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const parsed = deleteSchema.safeParse({
      id: String(formData.get("id") ?? ""),
    });
    if (!parsed.success) {
      return { error: "Select a valid ticket view." };
    }
    assertCustomViewId(parsed.data.id);
    await deleteTicketView(getPrismaClient(), {
      actor,
      id: parsed.data.id,
    });
    revalidatePath("/workspace/tickets");
    return { success: "Ticket view deleted." };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderTicketViewsAction(
  _previous: TicketViewActionState,
  formData: FormData,
): Promise<TicketViewActionState> {
  const actor = await requireRole(["ADMIN"]);
  try {
    const parsed = reorderSchema.safeParse({
      idsInOrder: parseJsonField(
        formData.get("idsInOrder"),
        "Provide ticket view order as a JSON array.",
      ),
    });
    if (!parsed.success) {
      return { error: "Provide a valid ticket view order." };
    }
    for (const id of parsed.data.idsInOrder) {
      assertCustomViewId(id);
    }
    await reorderTicketViews(getPrismaClient(), {
      actor,
      idsInOrder: parsed.data.idsInOrder,
    });
    revalidatePath("/workspace/tickets");
    return { success: "Ticket views reordered." };
  } catch (error) {
    return fail(error);
  }
}

function parseSortField(value: FormDataEntryValue | null): TicketViewSort {
  return parseTicketViewSort(String(value ?? ""));
}

function parseJsonField(value: FormDataEntryValue | null, message: string): unknown {
  const raw = String(value ?? "").trim();
  if (!raw) {
    throw new Error(message);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(message);
  }
}

function assertCustomViewId(id: string): void {
  if (id.trim().toLowerCase().startsWith("system:")) {
    throw new Error("System ticket views cannot be changed.");
  }
}

function fail(error: unknown): TicketViewActionState {
  return {
    error: actionErrorMessage(error),
  };
}
