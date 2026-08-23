export default function NoticeLoading() {
  return (
    <main aria-busy="true" aria-label="Loading notices">
      <div className="h-16 animate-pulse rounded-lg bg-elevated" />
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="ui-panel h-44 animate-pulse" />
        <div className="ui-panel h-44 animate-pulse" />
      </div>
    </main>
  );
}
