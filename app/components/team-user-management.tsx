"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, KeyRound, Plus, Shield, UserCheck, UserX, X } from "lucide-react";

import {
  changeTeamRoleAction,
  createTeamUserAction,
  resetTeamPasswordAction,
  setTeamAccountStatusAction,
  type TeamActionState,
} from "../(protected)/team/actions";
import { PendingButton } from "./pending-button";
import { PageHeader } from "./page-header";
import { PersonName } from "./presence-mark";
import { StatusPill } from "./team-status";
import type { TeamMemberRecord } from "../../lib/team/server/team-service";
import {
  DEACTIVATE_CONFIRMATION,
  matchesDeactivateConfirmation,
} from "../../lib/team/domain/account-guards";
import {
  displayActiveSessions,
  displayLastActive,
  displayPasswordChanged,
  displayRole,
} from "../../lib/team/server/presenters";

const initialState: TeamActionState = {};
const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";
const actionButtonClass =
  "ui-btn h-9 px-3 text-xs font-medium whitespace-nowrap";
const stickyHeadClass =
  "sticky right-0 z-20 bg-card px-4 py-3 shadow-[-10px_0_16px_rgba(0,0,0,0.45)]";
const stickyCellClass = (deactivated: boolean) =>
  `sticky right-0 z-10 px-4 py-3 whitespace-nowrap shadow-[-10px_0_16px_rgba(0,0,0,0.45)] ${
    deactivated ? "bg-danger/10" : "bg-card"
  }`;

export function TeamUserManagement({
  activeAdminCount,
  actorId,
  members,
}: {
  activeAdminCount: number;
  actorId: string;
  members: TeamMemberRecord[];
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [resetFor, setResetFor] = useState<TeamMemberRecord | null>(null);
  const [roleFor, setRoleFor] = useState<TeamMemberRecord | null>(null);
  const [statusFor, setStatusFor] = useState<TeamMemberRecord | null>(null);

  return (
    <section>
      <PageHeader
        actions={
          <button
            className="ui-btn ui-btn-primary px-3 py-2"
            onClick={() => setAddOpen(true)}
            type="button"
          >
            <Plus aria-hidden size={14} />
            Add New User
          </button>
        }
        kicker="Team"
        subtitle={`${members.length} people · ${members.filter((member) => member.accountStatus === "ACTIVE").length} active. Add users, set role, reset password, or enable/disable.`}
        title="User Management"
      />

      {members.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">No team members yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              Create the first account to start assigning work.
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Active sessions</th>
                <th className="px-4 py-3">Last active</th>
                <th className="px-4 py-3">Last updated</th>
                <th className={stickyHeadClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr
                  className={`border-t border-border ${
                    member.accountStatus === "DISABLED" ? "bg-red-500/[0.06]" : ""
                  }`}
                  key={member.id}
                >
                  <td className="px-4 py-3 font-medium">
                    <div className="flex items-center gap-2">
                      <span>
                        <PersonName name={member.name} userId={member.id} />
                      </span>
                      {member.accountStatus === "DISABLED" ? (
                        <StatusPill status={member.accountStatus} />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-accent">
                    {member.employeeId}
                  </td>
                  <td className="px-4 py-3">{displayRole(member.role)}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={member.accountStatus} />
                  </td>
                  <td className="px-4 py-3">
                    {displayActiveSessions(member.activeSessionCount)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {displayLastActive(member.lastActiveAt)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {member.updatedAt.toISOString().slice(0, 10)}
                  </td>
                  <td className={stickyCellClass(member.accountStatus === "DISABLED")}>
                    <MemberActions
                      activeAdminCount={activeAdminCount}
                      actorId={actorId}
                      member={member}
                      onChangeRole={() => setRoleFor(member)}
                      onReset={() => setResetFor(member)}
                      onToggleStatus={() => setStatusFor(member)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {addOpen ? <AddUserModal onClose={() => setAddOpen(false)} /> : null}
      {roleFor ? (
        <ChangeRoleModal
          locked={
            roleFor.role === "ADMIN" &&
            roleFor.accountStatus === "ACTIVE" &&
            activeAdminCount <= 1
          }
          member={roleFor}
          onClose={() => setRoleFor(null)}
        />
      ) : null}
      {resetFor ? (
        <ResetPasswordModal
          member={resetFor}
          onClose={() => setResetFor(null)}
        />
      ) : null}
      {statusFor ? (
        <AccountStatusModal
          member={statusFor}
          onClose={() => setStatusFor(null)}
        />
      ) : null}
    </section>
  );
}

function MemberActions({
  activeAdminCount,
  actorId,
  member,
  onChangeRole,
  onReset,
  onToggleStatus,
}: {
  activeAdminCount: number;
  actorId: string;
  member: TeamMemberRecord;
  onChangeRole: () => void;
  onReset: () => void;
  onToggleStatus: () => void;
}) {
  const isSelf = member.id === actorId;
  const isLastAdmin =
    member.role === "ADMIN" &&
    member.accountStatus === "ACTIVE" &&
    activeAdminCount <= 1;
  const canDeactivate =
    !isSelf &&
    !isLastAdmin &&
    (member.accountStatus === "ACTIVE" ||
      member.accountStatus === "PENDING_ACTIVATION");
  const canActivate = !isSelf && member.accountStatus === "DISABLED";

  if (isSelf) {
    return (
      <p className="max-w-56 text-xs leading-5 text-muted">
        Use Change password for your own account.
      </p>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-white/[0.03] p-1">
      <button className={actionButtonClass} onClick={onChangeRole} type="button">
        <Shield aria-hidden size={13} />
        Change role
      </button>
      <button className={actionButtonClass} onClick={onReset} type="button">
        <KeyRound aria-hidden size={13} />
        Reset password
      </button>
      {canDeactivate ? (
        <button
          className={`${actionButtonClass} bg-red-500/15 text-red-200 hover:bg-red-500/25`}
          onClick={onToggleStatus}
          type="button"
        >
          <UserX aria-hidden size={13} />
          Deactivate
        </button>
      ) : null}
      {canActivate ? (
        <button
          className={`${actionButtonClass} bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25`}
          onClick={onToggleStatus}
          type="button"
        >
          <UserCheck aria-hidden size={13} />
          Activate
        </button>
      ) : null}
    </div>
  );
}

function AddUserModal({ onClose }: { onClose: () => void }) {
  const [state, action] = useActionState(
    async (previous: TeamActionState, formData: FormData) => {
      const result = await createTeamUserAction(previous, formData);
      if (!result.error) {
        onClose();
      }
      return result;
    },
    initialState,
  );

  return (
    <Modal onClose={onClose} title="Add New User" subtitle="Create a team member account">
      <form action={action} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <LabeledInput label="Employee ID" name="employeeId" required />
          <LabeledInput label="Name" name="name" required />
          <LabeledInput label="Designation" name="designation" required />
          <div>
            <label className="mb-2 block text-sm font-medium" htmlFor="role">
              Role
            </label>
            <select className={fieldClass} id="role" name="role" required>
              <option value="CS_EXECUTIVE">CS Executive</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <LabeledInput label="Email" name="email" type="email" />
          <LabeledInput label="Phone" name="phone" />
          <LabeledInput label="Joining date" name="joiningDate" type="date" />
          <LabeledInput
            autoComplete="new-password"
            label="Temporary password"
            name="password"
            required
            type="password"
          />
          <LabeledInput
            autoComplete="new-password"
            label="Confirm password"
            name="confirmPassword"
            required
            type="password"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            className="ui-btn px-3 py-2"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <PendingButton pendingLabel="Creating…">Create User</PendingButton>
        </div>
        <ActionError message={state.error} />
      </form>
    </Modal>
  );
}

function AccountStatusModal({
  member,
  onClose,
}: {
  member: TeamMemberRecord;
  onClose: () => void;
}) {
  const deactivate = member.accountStatus !== "DISABLED";
  const nextStatus = deactivate ? "DISABLED" : "ACTIVE";
  const [confirmText, setConfirmText] = useState("");
  const [state, action] = useActionState(
    async (previous: TeamActionState, formData: FormData) => {
      const result = await setTeamAccountStatusAction(previous, formData);
      if (!result.error) {
        onClose();
      }
      return result;
    },
    initialState,
  );
  const needsPassword = !deactivate && !member.hasCredential;
  const confirmed = matchesDeactivateConfirmation(confirmText);

  return (
    <Modal
      onClose={onClose}
      subtitle={`${member.name} · ${member.employeeId}`}
      title={deactivate ? "Deactivate account" : "Activate account"}
    >
      <form action={action} className="space-y-4">
        <input name="employeeId" type="hidden" value={member.employeeId} />
        <input name="nextStatus" type="hidden" value={nextStatus} />
        {deactivate ? (
          <div className="space-y-4 rounded-xl border border-red-500/35 bg-red-500/10 p-4">
            <div className="flex gap-3">
              <AlertTriangle
                aria-hidden
                className="mt-0.5 shrink-0 text-danger"
                size={18}
              />
              <div>
                <p className="text-sm font-semibold text-red-100">
                  This will immediately block sign-in
                </p>
                <p className="mt-1 text-sm leading-6 text-red-100/75">
                  {member.name} will not be able to sign in until you activate
                  this account again. Assigned tickets stay assigned.
                </p>
              </div>
            </div>
            <div>
              <label
                className="mb-2 block text-sm font-medium text-red-50"
                htmlFor="deactivate-confirm"
              >
                Type <span className="font-mono">{DEACTIVATE_CONFIRMATION}</span>{" "}
                to confirm
              </label>
              <input
                autoComplete="off"
                className="ui-field w-full border-danger/40 bg-danger/10 px-3 py-2 text-sm text-white"
                id="deactivate-confirm"
                name="confirmText"
                onChange={(event) => setConfirmText(event.target.value)}
                placeholder={DEACTIVATE_CONFIRMATION}
                spellCheck={false}
                value={confirmText}
              />
            </div>
          </div>
        ) : (
          <p className="text-sm leading-6 text-muted">
            {needsPassword
              ? "This account has no password yet. Reset password first, then they can sign in."
              : "They will be able to sign in again with their current password."}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            className="ui-btn px-3 py-2"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          {needsPassword ? null : (
            <PendingButton
              className={
                deactivate
                  ? "rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                  : undefined
              }
              disabled={deactivate && !confirmed}
              pendingLabel="Updating…"
            >
              {deactivate ? "Deactivate this account" : "Activate account"}
            </PendingButton>
          )}
        </div>
        <ActionError message={state.error} />
      </form>
    </Modal>
  );
}

function ChangeRoleModal({
  locked,
  member,
  onClose,
}: {
  locked: boolean;
  member: TeamMemberRecord;
  onClose: () => void;
}) {
  const [state, action] = useActionState(
    async (previous: TeamActionState, formData: FormData) => {
      const result = await changeTeamRoleAction(previous, formData);
      if (!result.error) {
        onClose();
      }
      return result;
    },
    initialState,
  );

  return (
    <Modal
      onClose={onClose}
      subtitle={`${member.name} · ${member.employeeId}`}
      title="Change role"
    >
      <form action={action} className="space-y-4">
        <input name="employeeId" type="hidden" value={member.employeeId} />
        <div>
          <p className="text-xs tracking-[0.12em] text-muted uppercase">
            Current role
          </p>
          <p className="mt-1 text-sm">{displayRole(member.role)}</p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="nextRole">
            New role
          </label>
          <select
            className={fieldClass}
            defaultValue={member.role}
            disabled={locked}
            id="nextRole"
            name="nextRole"
            required
          >
            <option value="ADMIN">Admin</option>
            <option value="CS_EXECUTIVE">CS Executive</option>
          </select>
          <p className="mt-2 text-xs leading-5 text-muted">
            Admin can manage users and assignments. CS Executive works tickets
            on the support desk.
          </p>
        </div>
        {locked ? (
          <p className="text-sm text-danger">
            The last active Admin cannot be demoted.
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            className="ui-btn px-3 py-2"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          {locked ? null : (
            <PendingButton pendingLabel="Saving…">Save role</PendingButton>
          )}
        </div>
        <ActionError message={state.error} />
      </form>
    </Modal>
  );
}

function ResetPasswordModal({
  member,
  onClose,
}: {
  member: TeamMemberRecord;
  onClose: () => void;
}) {
  const [state, action] = useActionState(
    async (previous: TeamActionState, formData: FormData) => {
      const result = await resetTeamPasswordAction(previous, formData);
      if (!result.error) {
        onClose();
      }
      return result;
    },
    initialState,
  );

  return (
    <Modal
      onClose={onClose}
      subtitle={`${member.name} · ${member.employeeId}`}
      title="Reset password"
    >
      <form action={action} className="space-y-4">
        <input name="employeeId" type="hidden" value={member.employeeId} />
        <div className="rounded-xl border border-border px-4 py-3">
          <p className="text-sm font-semibold">Password</p>
          <p className="mt-1 text-sm text-muted">
            {displayPasswordChanged(member.passwordChangedAt)}
          </p>
        </div>
        <LabeledInput
          autoComplete="new-password"
          label="New password"
          name="password"
          required
          type="password"
        />
        <LabeledInput
          autoComplete="new-password"
          label="Confirm new password"
          name="confirmPassword"
          required
          type="password"
        />
        <p className="text-xs leading-5 text-muted">
          At least 8 characters with upper, lower, and a digit. They must
          change this password at next sign-in.
        </p>
        <div className="flex justify-end gap-2">
          <button
            className="ui-btn px-3 py-2"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <PendingButton pendingLabel="Saving…">Reset password</PendingButton>
        </div>
        <ActionError message={state.error} />
      </form>
    </Modal>
  );
}

function Modal({
  children,
  onClose,
  subtitle,
  title,
}: {
  children: ReactNode;
  onClose: () => void;
  subtitle: string;
  title: string;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        aria-labelledby="team-modal-title"
        aria-modal="true"
        className="ui-panel max-h-[90vh] w-full max-w-lg overflow-y-auto p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold" id="team-modal-title">
              {title}
            </h2>
            <p className="mt-1 text-xs text-muted">{subtitle}</p>
          </div>
          <button
            aria-label="Close"
            className="rounded-lg p-1 text-muted hover:bg-white/5"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function LabeledInput({
  autoComplete,
  label,
  name,
  required,
  type = "text",
}: {
  autoComplete?: string;
  label: string;
  name: string;
  required?: boolean;
  type?: string;
}) {
  const id = `user-${name}`;
  return (
    <div>
      <label className="mb-2 block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        autoComplete={autoComplete}
        className={fieldClass}
        id={id}
        name={name}
        required={required}
        type={type}
      />
    </div>
  );
}

function ActionError({ message }: { message?: string }) {
  return (
    <p aria-live="polite" className="w-full text-xs text-danger">
      {message ?? ""}
    </p>
  );
}
