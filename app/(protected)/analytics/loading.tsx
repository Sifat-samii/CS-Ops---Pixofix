export default function AnalyticsLoading() {
  return (
    <main aria-busy="true" aria-label="Loading support analytics">
      <div className="h-16 animate-pulse rounded-lg bg-elevated" />
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="ui-panel h-24 animate-pulse" key={index} />
        ))}
      </div>
      <div className="mt-4 ui-panel h-72 animate-pulse" />
    </main>
  );
}
