import {
  ianaTimeZone,
  type ClientContactKind,
} from "../domain/normalize";
import type { ClientContactRecord, ClientRecord } from "./client-service";
import { avatarColor, personInitials } from "../../team/server/presenters";

export { avatarColor, personInitials };

export function displayOptional(value: string | null | undefined): string {
  return value && value.trim() !== "" ? value : "Not set";
}

export function displayCompanyName(client: ClientRecord): string {
  return client.companyName && client.companyName.trim() !== ""
    ? client.companyName
    : client.internalName;
}

export function pocOf(client: ClientRecord): ClientContactRecord | null {
  return client.contacts.find((contact) => contact.kind === "POC") ?? null;
}

export function contactsOfKind(
  client: ClientRecord,
  kind: ClientContactKind,
): ClientContactRecord[] {
  return client.contacts.filter((contact) => contact.kind === kind);
}

export function completenessLabel(complete: boolean): string {
  return complete ? "Complete" : "Incomplete";
}

export function displayLocalTime(
  timeZone: string | null,
  country: string | null,
  now = new Date(),
): string | null {
  const iana = ianaTimeZone(timeZone, country);
  if (!iana) {
    return null;
  }
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: iana,
    timeZoneName: "short",
  }).format(now);
}

export function contactLabel(contact: ClientContactRecord): string {
  if (contact.name && contact.email) {
    return `${contact.name} · ${contact.email}`;
  }
  return contact.name ?? contact.email ?? "Not set";
}

export function kindLabel(kind: ClientContactKind): string {
  if (kind === "POC") {
    return "Point of contact";
  }
  if (kind === "INTERNAL") {
    return "Internal CC";
  }
  return "CC";
}
