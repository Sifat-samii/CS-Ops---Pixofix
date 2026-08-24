"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  KeyRound,
  Plus,
  Shield,
  UserCheck,
  UserX,
  X,
} from "lucide-react";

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
  "ui-btn !min-h-8 h-8 w-8 justify-center !gap-0 rounded-lg border border-border bg-surface/80 !p-0 shadow-sm transition hover:-translate-y-px hover:border-accent/45 hover:bg-hover-fill focus-visible:ring-2 focus-visible:ring-accent/45";
const actionHeadClass = "bg-elevated/45 !px-2.5 !py-3.5 text-center";
const actionCellClass = (deactivated: boolean) =>
  `!px-2.5 !py-3.5 text-center whitespace-nowrap ${
    deactivated ? "bg-danger/[0.04]" : "bg-transparent"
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
        <div className="ui-panel overflow-hidden shadow-[0_16px_40px_rgb(0_0_0_/_0.12)]">
          <table
            aria-label="User accounts"
            className="ui-table w-full table-fixed"
          >
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[11%]" />
              <col className="w-[12%]" />
              <col className="w-[11%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-elevated/45 !text-[11px] leading-4 !tracking-[0.08em] text-muted uppercase">
              <tr>
                <th className="!py-3.5 !pr-2.5 !pl-6">Name</th>
                <th className="!px-2.5 !py-3.5">Employee ID</th>
                <th className="!px-2.5 !py-3.5">Role</th>
                <th className="!px-2.5 !py-3.5">Status</th>
                <th className="!px-2.5 !py-3.5 text-center">Active sessions</th>
                <th className="!px-2.5 !py-3.5">Last active</th>
                <th className="!px-2.5 !py-3.5">Last updated</th>
                <th className={actionHeadClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr
                  className={`group border-t border-border transition-colors odd:bg-white/[0.012] hover:bg-accent/[0.045] ${
                    member.accountStatus === "DISABLED"
                      ? "bg-red-500/[0.06]"
                      : ""
                  }`}
                  key={member.id}
                >
                  <td className="overflow-hidden !py-3.5 !pr-2.5 !pl-6 font-medium">
                    <PersonName
                      className="w-full text-[14px] font-semibold tracking-tight"
                      name={member.name}
                      userId={member.id}
                    />
                  </td>
                  <td className="!px-2.5 !py-3.5 font-mono text-[13px] font-medium text-accent">
                    {member.employeeId}
                  </td>
                  <td className="truncate !px-2.5 !py-3.5 text-[13px] font-medium">
                    {displayRole(member.role)}
                  </td>
                  <td className="overflow-hidden !px-2.5 !py-3.5">
                    <StatusPill status={member.accountStatus} />
                  </td>
                  <td className="!px-2.5 !py-3.5 text-center text-[13px] font-medium">
                    {displayActiveSessions(member.activeSessionCount)}
                  </td>
                  <td className="!px-2.5 !py-3.5 font-mono text-[13px] leading-5 text-muted">
                    <LastActive value={member.lastActiveAt} />
                  </td>
                  <td className="!px-2.5 !py-3.5 font-mono text-[13px] text-muted">
                    <UpdatedDate value={member.updatedAt} />
                  </td>
                  <td
                    className={actionCellClass(
                      member.accountStatus === "DISABLED",
                    )}
                  >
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

function LastActive({ value }: { value: Date | null }) {
  if (!value) return null;
  const [date, time] = displayLastActive(value).split(", ");
  return (
    <time className="block leading-5" dateTime={value.toISOString()}>
      <span className="block whitespace-nowrap text-text-primary/80">
        {date}
      </span>
      <span className="block whitespace-nowrap text-[11px] text-muted/80">
        {time}
      </span>
    </time>
  );
}

function UpdatedDate({ value }: { value: Date }) {
  const [date] = displayLastActive(value).split(", ");
  return (
    <time
      className="whitespace-nowrap text-text-primary/75"
      dateTime={value.toISOString()}
    >
      {date}
    </time>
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
      <p
        className="inline-flex items-center rounded-full border border-border bg-elevated/60 px-2.5 py-1 text-xs font-medium text-muted"
        title="Use Change password for your own account."
      >
        Current account
      </p>
    );
  }

  return (
    <div className="inline-flex items-center gap-0.5 rounded-xl border border-border bg-elevated/70 p-1 shadow-sm">
      <button
        aria-label="Change role"
        className={actionButtonClass}
        onClick={onChangeRole}
        title="Change role"
        type="button"
      >
        <Shield aria-hidden size={14} strokeWidth={1.8} />
      </button>
      <button
        aria-label="Reset password"
        className={actionButtonClass}
        onClick={onReset}
        title="Reset password"
        type="button"
      >
        <KeyRound aria-hidden size={14} strokeWidth={1.8} />
      </button>
      {canDeactivate ? (
        <button
          className={`${actionButtonClass} border-danger/45 bg-danger/10 text-danger hover:border-danger hover:bg-danger hover:text-white`}
          aria-label="Deactivate"
          onClick={onToggleStatus}
          type="button"
          title="Deactivate"
        >
          <UserX aria-hidden size={14} strokeWidth={1.8} />
        </button>
      ) : null}
      {canActivate ? (
        <button
          className={`${actionButtonClass} border-success/45 bg-success/10 text-success hover:border-success hover:bg-success hover:text-white`}
          onClick={onToggleStatus}
          aria-label="Activate"
          type="button"
          title="Activate"
        >
          <UserCheck aria-hidden size={14} strokeWidth={1.8} />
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
    <Modal
      onClose={onClose}
      title="Add New User"
      subtitle="Create a team member account"
    >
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
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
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
          <div className="space-y-4 rounded-xl border border-danger/35 bg-danger/[0.06] p-4">
            <div className="flex gap-3">
              <AlertTriangle
                aria-hidden
                className="mt-0.5 shrink-0 text-danger"
                size={18}
              />
              <div>
                <p className="text-sm font-semibold text-danger">
                  This will immediately block sign-in
                </p>
                <p className="mt-1 text-sm leading-6 text-text-primary/75">
                  {member.name} will not be able to sign in until you activate
                  this account again. Assigned tickets stay assigned.
                </p>
              </div>
            </div>
            <div>
              <label
                className="mb-2 block text-sm font-medium text-text-primary"
                htmlFor="deactivate-confirm"
              >
                Type{" "}
                <span className="font-mono">{DEACTIVATE_CONFIRMATION}</span> to
                confirm
              </label>
              <input
                autoComplete="off"
                className="ui-field w-full border-danger/45 bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-muted/70 focus:border-danger/70 focus:shadow-[0_0_0_3px_rgb(220_38_38_/_0.14)]"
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
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
            Cancel
          </button>
          {needsPassword ? null : (
            <PendingButton
              className={
                deactivate
                  ? "inline-flex min-h-10 items-center justify-center rounded-lg border border-danger bg-danger px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 focus-visible:ring-2 focus-visible:ring-danger/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:border-danger/25 disabled:bg-danger/10 disabled:text-danger/70 disabled:shadow-none"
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
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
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
          At least 8 characters with upper, lower, and a digit. They must change
          this password at next sign-in.
        </p>
        <div className="flex justify-end gap-2">
          <button className="ui-btn px-3 py-2" onClick={onClose} type="button">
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
            className="rounded-lg p-1 text-muted transition hover:bg-hover-fill hover:text-text-primary"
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
