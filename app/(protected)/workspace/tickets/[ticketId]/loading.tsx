export default function TicketDetailLoading() {
  return (
    <div aria-busy="true" aria-label="Loading ticket" className="animate-pulse">
      <div className="grid gap-5 xl:grid-cols-[18rem_minmax(0,1fr)_21rem]">
        <div className="h-96 rounded-2xl bg-card" />
        <div className="h-96 rounded-2xl bg-card" />
        <div className="h-96 rounded-2xl bg-card" />
      </div>
      <span className="sr-only">Loading ticket</span>
    </div>
  );
}
