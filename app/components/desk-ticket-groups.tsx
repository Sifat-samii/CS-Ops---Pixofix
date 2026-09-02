"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";

import {
  bulkTicketAction,
  type BulkTicketOperation,
  type BulkTicketResult,
} from "../(protected)/tickets/actions";
import type { AppRole } from "../../lib/auth/authorization";
import { groupTicketsByDeskStatus } from "../../lib/tickets/domain/desk-groups";
import { TicketTable, type TicketRow } from "./ticket-table";
import {
  TicketBulkBar,
  type TicketBulkBarAgentOption,
} from "./ticket-bulk-bar";

export type DeskAgentOption = TicketBulkBarAgentOption;

export function DeskTicketGroups({
  agents,
  emptyMessage,
  role,
  rows,
  showTake,
  viewerId,
}: {
  agents: DeskAgentOption[];
  emptyMessage: string;
  role: AppRole;
  rows: TicketRow[];
  showTake: boolean;
  viewerId: string;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [result, setResult] = useState<BulkTicketResult | null>(null);
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => groupTicketsByDeskStatus(rows), [rows]);

  // Desk Take-first: unassigned peek rows stay unlinkable. Followed tickets open from Views.
  const canOpen = useCallback(
    (row: TicketRow) => role === "ADMIN" || row.assigneeId === viewerId,
    [role, viewerId],
  );

  const visibleIds = useMemo(() => rows.map((row) => row.id), [rows]);
  const selectedCount = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)).length,
    [selectedIds, visibleIds],
  );

  const toggle = useCallback((ticketId: string, selected: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (selected) {
        next.add(ticketId);
      } else {
        next.delete(ticketId);
      }
      return next;
    });
  }, []);

  const toggleMany = useCallback((ticketIds: string[], selected: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const ticketId of ticketIds) {
        if (selected) {
          next.add(ticketId);
        } else {
          next.delete(ticketId);
        }
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setResult(null);
  }, []);

  const run = useCallback(
    (operation: BulkTicketOperation) => {
      const ticketIds = visibleIds.filter((id) => selectedIds.has(id));
      if (ticketIds.length === 0) {
        return;
      }
      setResult(null);
      startTransition(async () => {
        const outcome = await bulkTicketAction({ ticketIds, operation });
        setResult(outcome);
        if (outcome.succeeded > 0) {
          setSelectedIds(new Set());
          router.refresh();
        }
      });
    },
    [router, selectedIds, visibleIds],
  );

  if (rows.length === 0) {
    return (
      <div className="grid min-h-56 place-items-center p-6 text-center">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            No tickets here
          </h2>
          <p className="ui-subtitle mx-auto">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2 sm:px-4">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-muted">
          <input
            checked={selectedCount > 0 && selectedCount === visibleIds.length}
            className="size-3.5 cursor-pointer accent-accent"
            onChange={(event) => toggleMany(visibleIds, event.target.checked)}
            ref={(node) => {
              if (node) {
                node.indeterminate =
                  selectedCount > 0 && selectedCount !== visibleIds.length;
              }
            }}
            type="checkbox"
          />
          Select all {visibleIds.length} shown
        </label>
        <span className="text-xs text-muted">
          {selectedCount > 0 ? `${selectedCount} selected` : "No selection"}
        </span>
      </div>

      {groups.map((group) => (
        <details className="group/section" key={group.key} open>
          <summary className="flex cursor-pointer list-none items-center gap-2 border-b border-border bg-background/25 px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase sm:px-4">
            <ChevronDown
              aria-hidden
              className="transition-transform group-open/section:rotate-0 -rotate-90"
              size={14}
            />
            {group.label}
            <span className="rounded-full bg-hover-fill px-2 py-0.5 text-[11px] font-semibold normal-case">
              {group.rows.length}
            </span>
          </summary>
          <TicketTable
            canOpen={canOpen}
            emptyMessage={emptyMessage}
            framed={false}
            rows={group.rows}
            selection={{
              groupLabel: group.label,
              selectedIds,
              onToggle: toggle,
              onToggleMany: toggleMany,
            }}
            showTake={showTake}
            variant="desk"
          />
        </details>
      ))}

      {selectedCount > 0 || result ? (
        <TicketBulkBar
          agents={agents}
          onClear={clearSelection}
          onRun={run}
          pending={pending}
          result={result}
          role={role}
          selectedCount={selectedCount}
          viewerId={viewerId}
        />
      ) : null}
    </div>
  );
}
