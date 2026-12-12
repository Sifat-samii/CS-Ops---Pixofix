"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";

import { calendarDateInTimeZone, dateKey } from "../../lib/hr/calendar";
import {
  LEAVE_TYPE_OPTIONS,
  formatMonthDay,
} from "../../lib/hr/presenters";
import {
  leaveDayCount,
  leaveDisplayId,
  matchesLeaveReviewFilter,
  type LeaveReviewFilter,
} from "../../lib/leave/domain/display";
import type { LeaveType } from "../../lib/leave/domain/errors";
import type { LeaveRequestRecord } from "../../lib/leave/server/leave-service";
import {
  cancelLeaveRequestAction,
  createLeaveRequestAction,
  reviewLeaveRequestAction,
  type LeaveActionState,
} from "../(protected)/leave/actions";
import { FormError } from "./form-error";
import { LeaveStatusPill, LeaveTypePill } from "./leave-badges";
import { PageHeader } from "./page-header";
import { PersonName } from "./presence-mark";
import { PendingButton } from "./pending-button";

const emptyState: LeaveActionState = {};
const STATUS_OPTIONS: Array<{ id: LeaveReviewFilter; label: string }> = [
  { id: "all", label: "All decisions" },
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Accepted" },
  { id: "rejected", label: "Rejected" },
];

export function LeaveRequests({
  companyHolidayDates,
  dateFrom,
  dateTo,
  workingWeeklyHolidayDates,
  filter,
  isAdmin,
  inbox,
  mine,
  leaveType,
}: {
  companyHolidayDates: string[];
  dateFrom: string;
  dateTo: string;
  workingWeeklyHolidayDates: string[];
  filter: LeaveReviewFilter;
  isAdmin: boolean;
  inbox: LeaveRequestRecord[];
  mine: LeaveRequestRecord[];
  leaveType: LeaveType | "all";
}) {
  const rows = (isAdmin ? inbox : mine).filter(
    (row) =>
      matchesLeaveReviewFilter(row.status, filter) &&
      (leaveType === "all" || row.leaveType === leaveType) &&
      (dateFrom === "" || row.endDate >= dateFrom) &&
      (dateTo === "" || row.startDate <= dateTo),
  );
  const skipDates = new Set(companyHolidayDates);
  const workingWeeklyDates = new Set(workingWeeklyHolidayDates);

  return (
    <section>
      <PageHeader
        kicker="Leave"
        subtitle={
          isAdmin
            ? "Approve or reject pending leave applications"
            : "Request leave. Pending requests can be cancelled until an Admin reviews them."
        }
        title={isAdmin ? "Review Requests" : "My requests"}
      />

      {isAdmin ? null : <LeaveRequestForm />}

      <LeaveRequestFilters
        dateFrom={dateFrom}
        dateTo={dateTo}
        filter={filter}
        leaveType={leaveType}
      />

      {rows.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">
              {isAdmin ? "No leave requests" : "You have no current leave requests"}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              {isAdmin
                ? "Pending, approved, and rejected requests appear here."
                : "Submit a request to get started."}
            </p>
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">{isAdmin ? "Agent" : "Type"}</th>
                {isAdmin ? <th className="px-4 py-3">Type</th> : null}
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3">Days</th>
                <th className="px-4 py-3">Applied</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr className="border-t border-border" key={row.id}>
                  <td className="font-medium text-accent">
                    {leaveDisplayId(row.id)}
                  </td>
                  {isAdmin ? (
                    <td className="px-4 py-3 font-semibold">
                      <PersonName name={row.user.name} userId={row.user.id} />
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <LeaveTypePill type={row.leaveType} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">
                    {formatMonthDay(row.startDate)} → {formatMonthDay(row.endDate)}
                  </td>
                  <td className="px-4 py-3">
                    {leaveDayCount(
                      row.startDate,
                      row.endDate,
                      skipDates,
                      workingWeeklyDates,
                    )}d
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {formatMonthDay(
                      dateKey(calendarDateInTimeZone(new Date(row.createdAt))),
                    )}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-muted">
                    {row.reason.trim() || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <LeaveStatusPill status={row.status} />
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin && row.status === "PENDING" ? (
                      <ReviewActions requestId={row.id} />
                    ) : !isAdmin && row.status === "PENDING" ? (
                      <CancelAction requestId={row.id} />
                    ) : (
                      <span className="text-muted/50">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LeaveRequestFilters({ dateFrom, dateTo, filter, leaveType }: { dateFrom: string; dateTo: string; filter: LeaveReviewFilter; leaveType: LeaveType | "all" }) {
  return (
    <form className="ui-panel mb-6 flex flex-wrap items-end gap-3 p-4" method="get">
      <label className="grid gap-1 text-sm font-medium">Leave type<select className="ui-field px-3 py-2 text-sm" defaultValue={leaveType} name="type"><option value="all">All types</option>{LEAVE_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label className="grid gap-1 text-sm font-medium">Decision<select className="ui-field px-3 py-2 text-sm" defaultValue={filter} name="status">{STATUS_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="grid gap-1 text-sm font-medium">From<input className="ui-field px-3 py-2 text-sm" defaultValue={dateFrom} name="from" type="date" /></label>
      <label className="grid gap-1 text-sm font-medium">To<input className="ui-field px-3 py-2 text-sm" defaultValue={dateTo} name="to" type="date" /></label>
      <button className="ui-btn px-3 py-2 text-sm" type="submit">Apply filters</button>
      <Link className="ui-btn px-3 py-2 text-sm text-muted" href="/leave/requests">Clear</Link>
    </form>
  );
}

function LeaveRequestForm() {
  const [state, action] = useActionState(createLeaveRequestAction, emptyState);
  const [startDate, setStartDate] = useState("");
  return (
    <form
      action={action}
      aria-label="New leave request"
      className="ui-panel mb-6 space-y-3 p-4"
    >
      <h2 className="text-sm font-semibold">New request</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Leave type
        <select
          aria-label="Leave type"
          className="ui-field px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55"
          name="leaveType"
          required
        >
          {LEAVE_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Start date
        <input
          className="ui-field px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55"
          name="startDate"
          onChange={(event) => setStartDate(event.target.value)}
          required
          type="date"
        />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          End date
        <input
          className="ui-field px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55"
          name="endDate"
          min={startDate || undefined}
          required
          type="date"
        />
        </label>
      </div>
      <label className="grid gap-1.5 text-sm font-medium">
        Reason
      <textarea
        className="ui-field min-h-24 w-full px-3 py-2 text-sm"
        name="reason"
        placeholder="Add context for your request…"
        required
      />
      </label>
      <PendingButton pendingLabel="Submitting…">Submit request</PendingButton>
      <FormError message={state.error} />
    </form>
  );
}

function ReviewActions({ requestId }: { requestId: string }) {
  const [state, action] = useActionState(reviewLeaveRequestAction, emptyState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input name="requestId" type="hidden" value={requestId} />
      <ReviewButton decision="APPROVED" />
      <ReviewButton decision="REJECTED" />
      <FormError message={state.error} />
    </form>
  );
}

function ReviewButton({ decision }: { decision: "APPROVED" | "REJECTED" }) {
  const { pending } = useFormStatus();
  const approve = decision === "APPROVED";
  return (
    <button
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-55 ${
        approve ? "bg-success hover:bg-success/80" : "bg-danger hover:bg-danger/80"
      }`}
      disabled={pending}
      name="decision"
      type="submit"
      value={decision}
    >
      {approve ? <Check aria-hidden size={14} /> : <X aria-hidden size={14} />}
      {approve ? "Approve" : "Reject"}
    </button>
  );
}

function CancelAction({ requestId }: { requestId: string }) {
  const [state, action] = useActionState(cancelLeaveRequestAction, emptyState);
  return (
    <form action={action}>
      <input name="requestId" type="hidden" value={requestId} />
      <PendingButton
        className="ui-btn px-3 py-1.5 text-xs"
        pendingLabel="Cancelling…"
      >
        Cancel
      </PendingButton>
      <FormError message={state.error} />
    </form>
  );
}
