export default function TicketDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Loading ticket" className="animate-pulse">
      <div className="h-3 w-28 rounded bg-white/10" />
      <div className="mt-4 h-9 w-48 rounded bg-white/10" />
      <div className="mt-8 grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
        <div className="h-96 rounded-2xl bg-card" />
        <div className="h-96 rounded-2xl bg-card" />
      </div>
      <span className="sr-only">Loading ticket</span>
    </div>
  );
}
