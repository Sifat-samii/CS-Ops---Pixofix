export default function ProtectedLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="flex min-h-0 flex-1 animate-pulse flex-col"
    >
      <div className="min-h-0 flex-1 rounded-xl bg-card" />
      <span className="sr-only">Loading workspace</span>
    </div>
  );
}
