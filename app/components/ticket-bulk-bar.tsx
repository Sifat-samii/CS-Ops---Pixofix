"use client";

import { CheckCircle2, Loader2, X } from "lucide-react";
import { useState } from "react";

import type {
  BulkTicketOperation,
  BulkTicketResult,
} from "../(protected)/tickets/actions";
import type { AppRole } from "../../lib/auth/authorization";
import { TICKET_PRIORITIES } from "../../lib/tickets/domain/priority";
import type { TicketStatus } from "../../lib/tickets/domain/status";
import { statusLabel } from "../../lib/tickets/domain/status-label";

export type TicketBulkBarAgentOption = {
  id: string;
  name: string;
  employeeId: string;
};

const STATUS_ACTIONS: Array<{ label: string; value: TicketStatus }> = [
  { label: statusLabel("OPEN"), value: "OPEN" },
  { label: statusLabel("PENDING_CUSTOMER"), value: "PENDING_CUSTOMER" },
  { label: statusLabel("ON_HOLD"), value: "ON_HOLD" },
  { label: statusLabel("RESOLVED"), value: "RESOLVED" },
  { label: statusLabel("CLOSED"), value: "CLOSED" },
];

export function TicketBulkBar({
  agents,
  onClear,
  onRun,
  pending,
  result,
  role,
  selectedCount,
  showTagControls = false,
  viewerId,
}: {
  agents: TicketBulkBarAgentOption[];
  onClear: () => void;
  onRun: (operation: BulkTicketOperation) => void;
  pending: boolean;
  result: BulkTicketResult | null;
  role: AppRole;
  selectedCount: number;
  showTagControls?: boolean;
  viewerId: string;
}) {
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [tag, setTag] = useState("");

  return (
    <div
      aria-label="Bulk actions"
      className="sticky bottom-0 z-20 border-t border-accent/25 bg-elevated/95 px-3 py-3 backdrop-blur sm:px-4"
      role="region"
    >
      <div className="flex flex-wrap items-center gap-2">
        {selectedCount > 0 ? (
          <>
            <span className="mr-1 inline-flex items-center gap-1.5 rounded-lg bg-accent/12 px-2.5 py-1.5 text-xs font-semibold text-accent">
              {selectedCount} selected
            </span>

            <label className="sr-only" htmlFor="bulk-status">
              Set status for selected tickets
            </label>
            <select
              className="ui-field h-8 w-40 text-xs"
              disabled={pending}
              id="bulk-status"
              onChange={(event) => {
                const value = event.target.value;
                setStatus("");
                if (value) {
                  onRun({ kind: "status", toStatus: value as TicketStatus });
                }
              }}
              value={status}
            >
              <option value="">Set status…</option>
              {STATUS_ACTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="bulk-priority">
              Set priority for selected tickets
            </label>
            <select
              className="ui-field h-8 w-40 text-xs"
              disabled={pending}
              id="bulk-priority"
              onChange={(event) => {
                const value = event.target.value;
                setPriority("");
                if (value) {
                  onRun({
                    kind: "priority",
                    priority: value as (typeof TICKET_PRIORITIES)[number],
                  });
                }
              }}
              value={priority}
            >
              <option value="">Set priority…</option>
              {TICKET_PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {value.charAt(0) + value.slice(1).toLowerCase()}
                </option>
              ))}
            </select>

            {showTagControls ? (
              <>
                <label className="sr-only" htmlFor="bulk-tag">
                  Tag for selected tickets
                </label>
                <input
                  className="ui-field h-8 w-44 text-xs"
                  disabled={pending}
                  id="bulk-tag"
                  onChange={(event) => setTag(event.target.value)}
                  placeholder="Tag"
                  value={tag}
                />
                <button
                  className="ui-btn h-8 px-2.5 text-xs"
                  disabled={pending || tag.trim().length === 0}
                  onClick={() => {
                    const value = tag.trim();
                    if (!value) {
                      return;
                    }
                    onRun({ kind: "tag-add", tag: value });
                    setTag("");
                  }}
                  type="button"
                >
                  Add tag
                </button>
                <button
                  className="ui-btn h-8 px-2.5 text-xs"
                  disabled={pending || tag.trim().length === 0}
                  onClick={() => {
                    const value = tag.trim();
                    if (!value) {
                      return;
                    }
                    onRun({ kind: "tag-remove", tag: value });
                    setTag("");
                  }}
                  type="button"
                >
                  Remove tag
                </button>
              </>
            ) : null}

            {role === "ADMIN" ? (
              <>
                <button
                  className="ui-btn h-8 px-2.5 text-xs"
                  disabled={pending}
                  onClick={() => onRun({ kind: "take" })}
                  type="button"
                >
                  Claim
                </button>
                <button
                  className="ui-btn h-8 px-2.5 text-xs"
                  disabled={pending}
                  onClick={() => onRun({ kind: "release" })}
                  type="button"
                >
                  Release
                </button>
              </>
            ) : null}

            {role === "ADMIN" && agents.length > 0 ? (
              <>
                <label className="sr-only" htmlFor="bulk-assignee">
                  Assign selected tickets
                </label>
                <select
                  className="ui-field h-8 w-48 text-xs"
                  disabled={pending}
                  id="bulk-assignee"
                  onChange={(event) => {
                    const value = event.target.value;
                    setAssigneeId("");
                    if (value) {
                      onRun({ kind: "assign", assigneeId: value });
                    }
                  }}
                  value={assigneeId}
                >
                  <option value="">Assign to…</option>
                  {agents
                    .filter((agent) => agent.id !== viewerId)
                    .map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name} · {agent.employeeId}
                      </option>
                    ))}
                </select>
              </>
            ) : null}
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-muted">
            Bulk update finished
          </span>
        )}

        <button
          className="ui-icon-btn ml-auto size-8"
          onClick={onClear}
          title={selectedCount > 0 ? "Clear selection" : "Dismiss"}
          type="button"
        >
          <span className="sr-only">
            {selectedCount > 0 ? "Clear selection" : "Dismiss"}
          </span>
          <X aria-hidden size={14} />
        </button>
      </div>

      <div aria-live="polite" className="mt-2 min-h-4 text-xs">
        {pending ? (
          <p className="inline-flex items-center gap-1.5 text-muted">
            <Loader2 aria-hidden className="animate-spin" size={13} /> Applying to{" "}
            {selectedCount} tickets…
          </p>
        ) : null}
        {!pending && result?.error ? <p className="text-danger">{result.error}</p> : null}
        {!pending && result && !result.error ? (
          <div className="space-y-1">
            {result.succeeded > 0 ? (
              <p className="inline-flex items-center gap-1.5 text-success">
                <CheckCircle2 aria-hidden size={13} /> {result.succeeded} of{" "}
                {result.attempted} updated
              </p>
            ) : null}
            {result.failed.length > 0 ? (
              <ul className="space-y-0.5 text-danger">
                {result.failed.map((failure) => (
                  <li key={failure.ticketId}>
                    <span className="font-mono">{failure.number}</span>:{" "}
                    {failure.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
