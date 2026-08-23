export default function NotificationsLoading() {
  return (
    <section aria-busy="true" aria-label="Loading notifications">
      <div className="mb-5 h-8 w-48 animate-pulse rounded bg-border/60" />
      <div className="ui-panel h-40 animate-pulse" />
    </section>
  );
}
