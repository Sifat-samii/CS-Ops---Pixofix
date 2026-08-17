"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireRole } from "../../../lib/auth/guards";
import type { ClientContactKind } from "../../../generated/prisma/client";
import {
  createClient,
  updateClient,
  type ClientContactInput,
} from "../../../lib/clients/server/client-service";
import { getPrismaClient } from "../../../lib/prisma";

export type ClientActionState = {
  error?: string;
};

function fail(error: unknown): ClientActionState {
  return {
    error:
      error instanceof Error
        ? error.message
        : "The request could not be completed.",
  };
}

function contactsFromForm(formData: FormData): ClientContactInput[] {
  const contacts: ClientContactInput[] = [];
  for (let index = 0; index < 50; index += 1) {
    const kind = String(formData.get(`contactKind-${index}`) ?? "");
    if (kind !== "POC" && kind !== "CC" && kind !== "INTERNAL") {
      continue;
    }
    contacts.push({
      kind: kind as ClientContactKind,
      name: String(formData.get(`contactName-${index}`) ?? ""),
      email: String(formData.get(`contactEmail-${index}`) ?? ""),
    });
  }
  return contacts;
}

function accountFromForm(formData: FormData) {
  return {
    internalName: String(formData.get("internalName") ?? ""),
    companyName: String(formData.get("companyName") ?? ""),
    country: String(formData.get("country") ?? ""),
    timeZone: String(formData.get("timeZone") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    houseAccount: formData.get("houseAccount") === "on",
    contacts: contactsFromForm(formData),
  };
}

function revalidateClients(clientId?: string): void {
  revalidatePath("/clients");
  if (clientId) {
    revalidatePath(`/clients/${clientId}`);
  }
}

export async function createClientAction(
  _previous: ClientActionState,
  formData: FormData,
): Promise<ClientActionState> {
  let clientId = "";
  try {
    await requireRole(["ADMIN"]);
    const client = await createClient(getPrismaClient(), accountFromForm(formData));
    clientId = client.id;
    revalidateClients(client.id);
  } catch (error) {
    return fail(error);
  }
  redirect(`/clients/${clientId}`);
}

export async function updateClientAction(
  _previous: ClientActionState,
  formData: FormData,
): Promise<ClientActionState> {
  try {
    await requireRole(["ADMIN"]);
    const id = String(formData.get("clientId") ?? "");
    await updateClient(getPrismaClient(), {
      id,
      ...accountFromForm(formData),
    });
    revalidateClients(id);
    return {};
  } catch (error) {
    return fail(error);
  }
}
