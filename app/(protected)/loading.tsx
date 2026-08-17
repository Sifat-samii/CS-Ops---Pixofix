export default function ProtectedLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="min-h-screen bg-background lg:pl-64"
    >
      <div className="h-14 border-b border-border bg-surface/50" />
      <div className="mx-auto max-w-[96rem] animate-pulse p-4 sm:p-5">
        <div className="h-3 w-24 rounded bg-white/10" />
        <div className="mt-2 h-6 w-48 rounded bg-white/10" />
        <div className="mt-6 h-64 rounded-xl bg-card" />
      </div>
      <span className="sr-only">Loading workspace</span>
    </div>
  );
}
