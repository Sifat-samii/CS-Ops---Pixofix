"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import {
  createClientAction,
  updateClientAction,
  type ClientActionState,
} from "../(protected)/clients/actions";
import type { ClientRecord } from "../../lib/clients/server/client-service";
import { FormError } from "./form-error";
import { PendingButton } from "./pending-button";

const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

const COUNTRIES = [
  "UK",
  "USA",
  "Canada",
  "Australia",
  "New Zealand",
  "Norway",
] as const;

const TIME_ZONES = [
  "EST",
  "EDT",
  "PST",
  "PDT",
  "CST",
  "CDT",
  "GMT",
  "BST",
  "NZST",
  "AEST",
  "AEDT",
  "CEST",
  "CET",
] as const;

type ContactKind = "POC" | "CC" | "INTERNAL";

type DraftContact = {
  key: string;
  kind: ContactKind;
  name: string;
  email: string;
};

const initialState: ClientActionState = {};

function draftsFrom(client: ClientRecord | null): DraftContact[] {
  if (!client || client.contacts.length === 0) {
    return [{ key: "new-0", kind: "POC", name: "", email: "" }];
  }
  return client.contacts.map((contact, index) => ({
    key: contact.id || `existing-${index}`,
    kind: contact.kind,
    name: contact.name ?? "",
    email: contact.email ?? "",
  }));
}

export function ClientForm({
  client,
  onCancel,
}: {
  client?: ClientRecord;
  onCancel?: () => void;
}) {
  const action = client ? updateClientAction : createClientAction;
  const [state, formAction] = useActionState(action, initialState);
  const [contacts, setContacts] = useState<DraftContact[]>(() =>
    draftsFrom(client ?? null),
  );

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {client ? <input name="clientId" type="hidden" value={client.id} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <LabeledInput
          defaultValue={client?.internalName ?? ""}
          label="Internal name"
          name="internalName"
          required
        />
        <LabeledInput
          defaultValue={client?.companyName ?? ""}
          label="Company name"
          name="companyName"
        />
        <LabeledSelect
          defaultValue={client?.country ?? ""}
          label="Country"
          name="country"
          options={COUNTRIES}
        />
        <LabeledSelect
          defaultValue={client?.timeZone ?? ""}
          label="Time zone"
          name="timeZone"
          options={TIME_ZONES}
        />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          className="h-4 w-4 accent-accent"
          defaultChecked={client?.houseAccount ?? false}
          name="houseAccount"
          type="checkbox"
        />
        House account
      </label>

      <div>
        <label className="mb-2 block text-sm font-medium" htmlFor="client-notes">
          Notes
        </label>
        <textarea
          className={`${fieldClass} min-h-24`}
          defaultValue={client?.notes ?? ""}
          id="client-notes"
          name="notes"
        />
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Contacts</h3>
          <button
            className="ui-btn px-3 py-1.5 text-xs"
            onClick={() =>
              setContacts((current) => [
                ...current,
                {
                  key: `new-${current.length}-${Date.now()}`,
                  kind: "CC",
                  name: "",
                  email: "",
                },
              ])
            }
            type="button"
          >
            Add contact
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {contacts.map((contact, index) => (
            <div
              className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,1fr)_auto]"
              key={contact.key}
            >
              <label className="sr-only" htmlFor={`contactKind-${index}`}>
                Contact type {index + 1}
              </label>
              <select
                className={fieldClass}
                defaultValue={contact.kind}
                id={`contactKind-${index}`}
                name={`contactKind-${index}`}
              >
                <option value="POC">Point of contact</option>
                <option value="CC">CC</option>
                <option value="INTERNAL">Internal CC</option>
              </select>
              <label className="grid gap-1.5 text-xs font-medium">
                <span>Contact name {index + 1}</span>
              <input
                className={fieldClass}
                defaultValue={contact.name}
                name={`contactName-${index}`}
                placeholder="Name"
                type="text"
              />
              </label>
              <label className="grid gap-1.5 text-xs font-medium">
                <span>Contact email {index + 1}</span>
              <input
                className={fieldClass}
                defaultValue={contact.email}
                name={`contactEmail-${index}`}
                placeholder="Email"
                type="email"
                spellCheck={false}
              />
              </label>
              <button
                className="ui-btn px-3 py-2 text-xs"
                onClick={() =>
                  setContacts((current) =>
                    current.filter((row) => row.key !== contact.key),
                  )
                }
                type="button"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <PendingButton pendingLabel={client ? "Saving…" : "Creating…"}>
          {client ? "Save" : "Create client"}
        </PendingButton>
        {onCancel ? (
          <button className="ui-btn px-3 py-2" onClick={onCancel} type="button">
            Cancel
          </button>
        ) : (
          <Link className="ui-btn px-3 py-2" href="/clients">
            Cancel
          </Link>
        )}
      </div>
      <FormError message={state.error} />
    </form>
  );
}

function LabeledInput({
  defaultValue,
  label,
  name,
  required,
}: {
  defaultValue: string;
  label: string;
  name: string;
  required?: boolean;
}) {
  const id = `client-${name}`;
  return (
    <div>
      <label className="mb-2 block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        className={fieldClass}
        defaultValue={defaultValue}
        id={id}
        name={name}
        required={required}
        type="text"
      />
    </div>
  );
}

function LabeledSelect({
  defaultValue,
  label,
  name,
  options,
}: {
  defaultValue: string;
  label: string;
  name: string;
  options: readonly string[];
}) {
  const id = `client-${name}`;
  return (
    <div>
      <label className="mb-2 block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <select className={fieldClass} defaultValue={defaultValue} id={id} name={name}>
        <option value="">Not set</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        {defaultValue && !options.includes(defaultValue) ? (
          <option value={defaultValue}>{defaultValue}</option>
        ) : null}
      </select>
    </div>
  );
}
