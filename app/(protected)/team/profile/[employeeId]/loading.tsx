export default function TeamMemberLoading() {
  return (
    <div aria-busy="true" aria-label="Loading team member" className="animate-pulse">
      <div className="h-3 w-16 rounded bg-white/10" />
      <div className="mt-4 h-9 w-40 rounded bg-white/10" />
      <div className="mt-8 grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <div className="h-56 rounded-2xl bg-card" />
          <div className="h-40 rounded-2xl bg-card" />
          <div className="h-40 rounded-2xl bg-card" />
        </div>
        <div className="flex flex-col gap-4">
          <div className="h-72 rounded-2xl bg-card" />
          <div className="h-40 rounded-2xl bg-card" />
        </div>
      </div>
      <span className="sr-only">Loading team member</span>
    </div>
  );
}
