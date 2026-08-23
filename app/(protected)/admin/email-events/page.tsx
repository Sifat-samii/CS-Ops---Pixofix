import { PageHeader } from "../../../components/page-header";
import { listEmailEventRows } from "./actions";
import {
  ExcludedSendersForm,
  ReplayFailedEventsButton,
} from "./email-events-forms";

export default async function AdminEmailEventsPage() {
  const { events, excludedSenders } = await listEmailEventRows();

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        kicker="TUUO CS Ops"
        subtitle="Replay failed Gmail ingest events and manage excluded sender addresses."
        title="Email ingest"
        titleId="page-title"
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="ui-panel flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-text-primary">
                Failed and queued events
              </h2>
              <p className="text-sm text-muted">
                Replays up to 50 failed or needs-full-sync events.
              </p>
            </div>
            <ReplayFailedEventsButton />
          </div>
          {events.length === 0 ? (
            <p className="text-sm text-muted">No failed or queued events.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border text-muted">
                  <tr>
                    <th className="px-2 py-2 font-medium">Mailbox</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Provider event</th>
                    <th className="px-2 py-2 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr className="border-b border-border/60" key={event.id}>
                      <td className="px-2 py-2">{event.mailbox.address}</td>
                      <td className="px-2 py-2">{event.status}</td>
                      <td className="max-w-xs truncate px-2 py-2 font-mono text-xs">
                        {event.providerEventId}
                      </td>
                      <td className="px-2 py-2 text-muted">
                        {event.createdAt.toLocaleString("en-GB", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="ui-panel p-4">
          <ExcludedSendersForm initialValue={excludedSenders.join("\n")} />
        </div>
      </div>
    </section>
  );
}
