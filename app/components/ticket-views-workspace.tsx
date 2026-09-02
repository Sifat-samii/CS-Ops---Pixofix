"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  bulkTicketAction,
  type BulkTicketOperation,
  type BulkTicketResult,
} from "../(protected)/tickets/actions";
import type { AppRole } from "../../lib/auth/authorization";
import type { TicketRow } from "./ticket-table";
import { TicketTable } from "./ticket-table";
import { TicketBulkBar, type TicketBulkBarAgentOption } from "./ticket-bulk-bar";

export function TicketViewsWorkspace({
  agents,
  emptyMessage,
  role,
  rows,
  showTagControls,
  viewerId,
}: {
  agents: TicketBulkBarAgentOption[];
  emptyMessage: string;
  role: AppRole;
  rows: TicketRow[];
  showTagControls: boolean;
  viewerId: string;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [result, setResult] = useState<BulkTicketResult | null>(null);
  const [pending, startTransition] = useTransition();

  const visibleIds = useMemo(() => rows.map((row) => row.id), [rows]);
  const canOpen = useCallback(
    (row: TicketRow) =>
      role === "ADMIN" ||
      row.assigneeId === viewerId ||
      row.followers.some((person) => person.id === viewerId),
    [role, viewerId],
  );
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

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <TicketTable
          canOpen={canOpen}
          emptyMessage={emptyMessage}
          framed={false}
          rows={rows}
          selection={{
            groupLabel: "ticket views",
            selectedIds,
            onToggle: toggle,
            onToggleMany: toggleMany,
          }}
          showTake={false}
          variant="views"
        />
      </div>
      {selectedCount > 0 || result ? (
        <TicketBulkBar
          agents={agents}
          onClear={clearSelection}
          onRun={run}
          pending={pending}
          result={result}
          role={role}
          selectedCount={selectedCount}
          showTagControls={showTagControls}
          viewerId={viewerId}
        />
      ) : null}
    </div>
  );
}
