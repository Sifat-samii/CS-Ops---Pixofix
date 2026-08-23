"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Calendar, Edit2, Mail, MapPin, Phone, Shield } from "lucide-react";

import {
  updateTeamProfileAction,
  type TeamActionState,
} from "../(protected)/team/actions";
import { PendingButton } from "./pending-button";
import { PageHeader } from "./page-header";
import { StatusPill } from "./team-status";
import { splitPersonName } from "../../lib/team/domain/contact";
import type { TeamMemberRecord } from "../../lib/team/server/team-service";
import {
  avatarColor,
  displayContact,
  displayJoinedLabel,
  displayJoiningDate,
  displayRole,
  displayUnavailableMetric,
  permissionsForRole,
  personInitials,
} from "../../lib/team/server/presenters";
import { PresenceAvatar } from "./presence-mark";

const initialState: TeamActionState = {};

const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

export function TeamProfileView({
  canManage = true,
  member,
  ticketsResolved,
}: {
  canManage?: boolean;
  member: TeamMemberRecord;
  ticketsResolved: number;
}) {
  const [editing, setEditing] = useState(false);
  const names = splitPersonName(member.name);

  return (
    <section>
      <PageHeader
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Link className="ui-btn px-3 py-2" href="/team/profile">
                Back to list
              </Link>
              {editing ? null : (
                <button
                  className="ui-btn ui-btn-primary px-3 py-2"
                  onClick={() => setEditing(true)}
                  type="button"
                >
                  <Edit2 aria-hidden size={13} />
                  Edit Profile
                </button>
              )}
            </div>
          ) : undefined
        }
        kicker={canManage ? "Team" : "My work"}
        subtitle={
          canManage
            ? "Personal information. Missing values can be filled in later."
            : "Your personal information."
        }
        title="Profile"
      />

      <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4">
          <div className="ui-panel p-6 text-center">
            <PresenceAvatar className="mx-auto mb-4" pipSize="lg" userId={member.id}>
              <div
                className="grid h-20 w-20 place-items-center rounded-full text-2xl font-bold text-white"
                style={{
                  background: `linear-gradient(135deg, ${avatarColor(member.name)}, #A855F7)`,
                }}
              >
                {personInitials(member.name)}
              </div>
            </PresenceAvatar>
            <h2 className="text-lg font-bold">{member.name}</h2>
            <p className="mt-1 text-sm text-muted">{member.designation}</p>
            <div className="mt-3 flex justify-center">
              <StatusPill status={member.accountStatus} />
            </div>
          </div>

          <div className="ui-panel p-5">
            <h2 className="mb-4 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
              Contact
            </h2>
            <ContactRow icon={Mail} value={displayContact(member.email)} />
            <ContactRow icon={Phone} value={displayContact(member.phone)} />
            <ContactRow icon={MapPin} value={displayContact(member.location)} />
            <ContactRow
              icon={Calendar}
              value={displayJoinedLabel(member.joiningDate)}
            />
          </div>

          <div className="ui-panel p-5">
            <h2 className="mb-4 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
              Permissions
            </h2>
            <ul className="space-y-2.5">
              {permissionsForRole(member.role).map((permission) => (
                <li className="flex items-center gap-2 text-sm" key={permission}>
                  <Shield aria-hidden className="text-accent" size={12} />
                  {permission}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="ui-panel p-6">
            <h2 className="mb-5 text-sm font-semibold">Personal Information</h2>
            {editing && canManage ? (
              <ProfileForm member={member} onCancel={() => setEditing(false)} />
            ) : (
              <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
                <Field label="First Name" value={names.firstName} />
                <Field label="Last Name" value={names.lastName} />
                <Field label="Employee ID" mono value={member.employeeId} />
                <Field label="Designation" value={member.designation} />
                <Field label="Department" value={displayContact(member.department)} />
                <Field label="Role" value={displayRole(member.role)} />
                <Field label="Team" value={displayContact(member.teamLabel)} />
                <Field
                  label="Direct Manager"
                  value={displayContact(member.managerName)}
                />
                <Field label="Time Zone" value={displayContact(member.timeZone)} />
                <Field
                  label="Joining date"
                  value={displayJoiningDate(member.joiningDate)}
                />
              </dl>
            )}
          </div>

          <div className="ui-panel p-6">
            <h2 className="mb-5 text-sm font-semibold">Performance Summary</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Tickets Resolved"
                value={String(ticketsResolved)}
              />
              <StatCard label="Avg Handle Time" value={displayUnavailableMetric()} />
              <StatCard label="CSAT Score" value={displayUnavailableMetric()} />
              <StatCard label="SLA Compliance" value={displayUnavailableMetric()} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProfileForm({
  member,
  onCancel,
}: {
  member: TeamMemberRecord;
  onCancel: () => void;
}) {
  const names = splitPersonName(member.name);
  const [state, action] = useActionState(
    async (previous: TeamActionState, formData: FormData) => {
      const result = await updateTeamProfileAction(previous, formData);
      if (!result.error) {
        onCancel();
      }
      return result;
    },
    initialState,
  );

  return (
    <form action={action} className="space-y-4">
      <input name="employeeId" type="hidden" value={member.employeeId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <LabeledInput
          defaultValue={names.firstName}
          label="First Name"
          name="firstName"
          required
        />
        <LabeledInput
          defaultValue={names.lastName}
          label="Last Name"
          name="lastName"
        />
        <LabeledInput
          defaultValue={member.designation}
          label="Designation"
          name="designation"
          required
        />
        <LabeledInput
          defaultValue={member.department ?? ""}
          label="Department"
          name="department"
        />
        <LabeledInput
          defaultValue={member.teamLabel ?? ""}
          label="Team"
          name="teamLabel"
        />
        <LabeledInput
          defaultValue={member.managerName ?? ""}
          label="Direct Manager"
          name="managerName"
        />
        <LabeledInput
          defaultValue={member.timeZone ?? ""}
          label="Time Zone"
          name="timeZone"
        />
        <LabeledInput
          defaultValue={member.location ?? ""}
          label="Location"
          name="location"
        />
        <LabeledInput
          defaultValue={member.joiningDate?.toISOString().slice(0, 10) ?? ""}
          label="Joining date"
          name="joiningDate"
          type="date"
        />
        <LabeledInput
          defaultValue={member.email ?? ""}
          label="Email"
          name="email"
          type="email"
        />
        <LabeledInput
          defaultValue={member.phone ?? ""}
          label="Phone"
          name="phone"
        />
      </div>
      <p className="text-xs text-muted">
        Employee ID and role are changed in User Management.
      </p>
      <div className="flex flex-wrap gap-2">
        <PendingButton pendingLabel="Saving…">Save</PendingButton>
        <button
          className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-55"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      </div>
      <p aria-live="polite" className="text-sm text-danger">
        {state.error ?? ""}
      </p>
    </form>
  );
}

function LabeledInput({
  defaultValue,
  label,
  name,
  required,
  type = "text",
}: {
  defaultValue: string;
  label: string;
  name: string;
  required?: boolean;
  type?: string;
}) {
  const id = `profile-${name}`;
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
        type={type}
      />
    </div>
  );
}

function Field({
  label,
  mono,
  value,
}: {
  label: string;
  mono?: boolean;
  value: string;
}) {
  return (
    <div>
      <dt className="text-xs tracking-[0.12em] text-muted uppercase">
        {label}
      </dt>
      <dd
        className={`mt-0.5 min-h-5 text-sm ${mono ? "font-mono" : ""} ${value === "Not set" ? "text-muted" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

function ContactRow({
  icon: Icon,
  value,
}: {
  icon: typeof Mail;
  value: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-2.5 text-sm last:mb-0">
      <Icon aria-hidden className="shrink-0 text-muted/70" size={14} />
      <span className={`min-h-5 min-w-0 truncate ${value === "Not set" ? "text-muted" : ""}`}>{value}</span>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.035] p-4">
      <p className={`min-h-7 ${value === "Not available yet" ? "text-sm font-medium text-muted" : "text-xl font-bold"}`}>{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}
