"use client";

import Link from "next/link";
import { useState } from "react";
import { Clock3, Globe2, Mail, StickyNote } from "lucide-react";

import type { ClientRecord } from "../../lib/clients/server/client-service";
import {
  avatarColor,
  completenessLabel,
  contactLabel,
  contactsOfKind,
  displayLocalTime,
  displayOptional,
  kindLabel,
  personInitials,
} from "../../lib/clients/server/presenters";
import { ClientForm } from "./client-form";
import { PageHeader } from "./page-header";

export function ClientProfileView({
  canEdit,
  client,
}: {
  canEdit: boolean;
  client: ClientRecord;
}) {
  const [editing, setEditing] = useState(false);
  const localTime = displayLocalTime(client.timeZone, client.country);
  const poc = contactsOfKind(client, "POC");
  const cc = contactsOfKind(client, "CC");
  const internal = contactsOfKind(client, "INTERNAL");

  return (
    <section>
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className="ui-btn px-3 py-2" href="/clients">
              Back to list
            </Link>
            {canEdit && !editing ? (
              <button
                className="ui-btn px-3 py-2"
                onClick={() => setEditing(true)}
                type="button"
              >
                Edit client
              </button>
            ) : null}
          </div>
        }
        kicker="Clients"
        subtitle={
          client.companyName && client.companyName !== client.internalName
            ? client.companyName
            : "Account card for CS lookup and mailing."
        }
        title={client.internalName}
      />

      {editing ? (
        <div className="ui-panel p-6">
          <ClientForm client={client} onCancel={() => setEditing(false)} />
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="flex flex-col gap-4">
            <div className="ui-panel p-6 text-center">
              <div
                className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full text-2xl font-bold text-white"
                style={{
                  background: `linear-gradient(135deg, ${avatarColor(client.internalName)}, #38BDF8)`,
                }}
              >
                {personInitials(client.internalName)}
              </div>
              <h2 className="text-lg font-bold">{client.internalName}</h2>
              <p className="mt-1 text-sm text-muted">
                {client.companyName ?? "No company name"}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                <span
                  className={`ui-pill border ${
                    client.complete
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-warning/30 bg-warning/10 text-warning"
                  }`}
                >
                  {completenessLabel(client.complete)}
                </span>
                {client.houseAccount ? (
                  <span className="ui-pill border border-accent/30 bg-accent/10 text-accent">
                    House account
                  </span>
                ) : null}
              </div>
            </div>

            <div className="ui-panel p-5">
              <h2 className="mb-4 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
                Location
              </h2>
              <MetaRow
                icon={Globe2}
                label="Country"
                value={displayOptional(client.country)}
              />
              <MetaRow
                icon={Clock3}
                label="Time zone"
                value={
                  client.timeZone
                    ? localTime
                      ? `${client.timeZone} · ${localTime} now`
                      : client.timeZone
                    : "Not set"
                }
              />
            </div>
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            <ContactPanel contacts={poc} empty="No point of contact yet." title="Point of contact" />
            <ContactPanel contacts={cc} empty="No CC contacts." title="CC" />
            <ContactPanel
              contacts={internal}
              empty="No internal CCs."
              title="Internal CC"
            />
            <div className="ui-panel p-6">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <StickyNote aria-hidden size={14} />
                Notes
              </h2>
              <p className="min-h-5 text-sm leading-6 text-muted">
                {client.notes ?? "No notes."}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function MetaRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Globe2;
  label: string;
  value: string;
}) {
  return (
    <div className="mb-3 last:mb-0">
      <p className="text-xs tracking-[0.12em] text-muted uppercase">{label}</p>
      <p className="mt-1 flex items-center gap-2 text-sm">
        <Icon aria-hidden className="text-accent" size={14} />
        {value}
      </p>
    </div>
  );
}

function ContactPanel({
  contacts,
  empty,
  title,
}: {
  contacts: ClientRecord["contacts"];
  empty: string;
  title: string;
}) {
  return (
    <div className="ui-panel p-6">
      <h2 className="mb-4 text-sm font-semibold">{title}</h2>
      {contacts.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {contacts.map((contact) => (
            <li key={contact.id}>
              <p className="text-sm font-medium">{contact.name ?? kindLabel(contact.kind)}</p>
              {contact.email ? (
                <a
                  className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
                  href={`mailto:${contact.email}`}
                >
                  <Mail aria-hidden size={13} />
                  {contact.email}
                </a>
              ) : (
                <p className="mt-0.5 text-sm text-muted">{contactLabel(contact)}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
