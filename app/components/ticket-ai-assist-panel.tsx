import type { TicketCategory } from "../../lib/tickets/domain/category";
import type { TicketPriority } from "../../lib/tickets/domain/priority";
import { ApplyAiTriageForm } from "./ticket-triage-forms";

export function TicketAiAssistPanel({
  canWork,
  currentCategory,
  currentPriority,
  insight,
  ticketId,
}: {
  canWork: boolean;
  currentCategory: TicketCategory;
  currentPriority: TicketPriority;
  insight: {
    id: string;
    status: string;
    category: string | null;
    priority: TicketPriority | null;
    summary: string | null;
    suggestedReply: string | null;
  } | null;
  ticketId: string;
}) {
  return (
    <div className="space-y-3 px-3 py-3 text-sm">
      {!insight || insight.status === "FAILED" ? (
        <p className="text-muted">
          Advisory AI is unavailable. Ticketing continues without it.
        </p>
      ) : insight.status === "PENDING" ? (
        <p className="text-muted">Analyzing the latest email…</p>
      ) : (
        <>
          {insight.summary ? <p>{insight.summary}</p> : null}
          {insight.suggestedReply ? (
            <p className="text-muted">{insight.suggestedReply}</p>
          ) : null}
          {canWork ? (
            <ApplyAiTriageForm
              currentCategory={currentCategory}
              currentPriority={currentPriority}
              insight={{
                id: insight.id,
                category: insight.category,
                priority: insight.priority,
                summary: insight.summary,
              }}
              ticketId={ticketId}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
