import { TICKET_PRIORITIES, priorityLabel } from "../../lib/tickets/domain/priority";
import { TICKET_STATUSES } from "../../lib/tickets/domain/status";
import { statusLabel } from "../../lib/tickets/domain/status-label";
import type { TicketViewWorkScope } from "../../lib/tickets/domain/views";
import {
  workScopeChoicesForBaseView,
  workToParam,
  type TicketViewsUrlState,
} from "../(protected)/workspace/tickets/(views)/query";

type MailboxOption = { id: string; address: string };

const fieldClass = "ui-field h-8 min-w-0 px-2.5 text-xs";

export function TicketViewsFilters({
  mailboxes,
  state,
  workScope,
}: {
  mailboxes: MailboxOption[];
  state: TicketViewsUrlState;
  workScope: TicketViewWorkScope;
}) {
  const workChoices = workScopeChoicesForBaseView(workScope);
  return (
    <form
      action="/workspace/tickets"
      aria-label="Filter this view"
      className="flex min-w-0 flex-wrap items-center gap-2"
      method="get"
    >
      <input name="v" type="hidden" value={state.v} />
      {state.sort ? <input name="sort" type="hidden" value={state.sort} /> : null}
      <input
        aria-label="Search tickets in this view"
        className={`${fieldClass} min-w-[12rem] flex-1`}
        defaultValue={state.q ?? ""}
        id="ticket-views-search"
        name="q"
        placeholder="Search number, subject, or customer"
      />
      <select aria-label="Status" className={fieldClass} defaultValue={state.status ?? ""} name="status">
        <option value="">All statuses</option>
        {TICKET_STATUSES.map((status) => (
          <option key={status} value={status}>
            {statusLabel(status)}
          </option>
        ))}
      </select>
      <select aria-label="Priority" className={fieldClass} defaultValue={state.priority ?? ""} name="priority">
        <option value="">All priorities</option>
        {TICKET_PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {priorityLabel(priority)}
          </option>
        ))}
      </select>
      <select aria-label="Mailbox" className={fieldClass} defaultValue={state.mailbox ?? ""} name="mailbox">
        <option value="">All mailboxes</option>
        {mailboxes.map((mailbox) => (
          <option key={mailbox.id} value={mailbox.id}>
            {mailbox.address}
          </option>
        ))}
      </select>
      {workScope === "BOTH" ? (
        <select
          aria-label="Work scope"
          className={fieldClass}
          defaultValue={state.work ? workToParam(state.work) : ""}
          name="work"
        >
          {workChoices.map((choice) => (
            <option key={choice.label} value={choice.value ? workToParam(choice.value) : ""}>
              {choice.label}
            </option>
          ))}
        </select>
      ) : (
        <div className="inline-flex h-8 items-center px-1 text-xs text-muted">
          {workChoices[0]?.label}
        </div>
      )}
      <input
        aria-label="Tag"
        className={`${fieldClass} w-28`}
        defaultValue={state.tag ?? ""}
        name="tag"
        placeholder="Tag"
      />
      <button className="ui-btn ui-btn-primary h-8 px-3 text-xs" type="submit">
        Apply
      </button>
    </form>
  );
}
