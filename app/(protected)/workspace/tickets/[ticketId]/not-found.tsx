import Link from "next/link";

export default function TicketNotFound() {
  return (
    <section className="ui-panel-dashed m-6" role="alert">
      <div>
        <h1 className="text-lg font-semibold">You can’t open this ticket</h1>
        <p className="mt-1 max-w-md text-sm text-muted">
          It may have been reassigned, released to the queue, or it no longer
          exists. Close this tab and pick your next ticket from Support Desk.
        </p>
        <Link className="ui-btn ui-btn-primary mt-4" href="/workspace/support-desk">
          Back to Support Desk
        </Link>
      </div>
    </section>
  );
}
