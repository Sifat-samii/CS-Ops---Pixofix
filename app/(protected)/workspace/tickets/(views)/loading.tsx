export default function TicketViewsLoading() {
  return (
    <section
      aria-busy="true"
      className="flex h-[calc(100dvh-var(--header))] min-h-0 overflow-hidden border-b border-border bg-surface"
    >
      <div className="hidden w-72 shrink-0 border-r border-border xl:block">
        <div className="px-3 py-3">
          <div className="h-4 w-16 animate-pulse rounded bg-white/[0.04]" />
          <div className="mt-1 h-5 w-28 animate-pulse rounded bg-white/[0.04]" />
        </div>
        <div className="border-t border-border">
          <div className="h-10 animate-pulse border-b border-border bg-white/[0.03]" />
          <div className="h-10 animate-pulse border-b border-border bg-white/[0.03]" />
          <div className="h-10 animate-pulse border-b border-border bg-white/[0.03]" />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-border px-4 py-2">
          <div className="h-5 w-40 animate-pulse rounded bg-white/[0.04]" />
          <div className="mt-2 h-8 animate-pulse rounded bg-white/[0.03]" />
        </div>
        <div className="min-h-0 flex-1 animate-pulse bg-white/[0.02]" />
      </div>
    </section>
  );
}
