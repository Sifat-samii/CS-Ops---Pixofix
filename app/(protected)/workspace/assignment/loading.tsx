export default function AssignmentLoading() {
  return (
    <section
      aria-busy="true"
      className="flex h-[calc(100dvh-var(--header))] min-h-0 overflow-hidden border-b border-border bg-surface"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-11 items-stretch gap-1 border-b border-border px-4">
          <div className="-mb-px w-16 animate-pulse border-b-2 border-accent/40" />
          <div className="w-12 animate-pulse bg-white/[0.04]" />
          <div className="w-16 animate-pulse bg-white/[0.04]" />
          <div className="w-10 animate-pulse bg-white/[0.04]" />
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="w-[18rem] shrink-0 border-r border-border p-3">
            <div className="h-4 w-16 animate-pulse rounded bg-white/[0.04]" />
            <div className="mt-2 h-7 animate-pulse rounded-lg bg-white/[0.04]" />
            <div className="mt-4 h-20 animate-pulse rounded-md bg-white/[0.03]" />
            <div className="mt-2 h-20 animate-pulse rounded-md bg-white/[0.03]" />
          </div>
          <div className="min-h-0 flex-1 animate-pulse bg-white/[0.02]" />
        </div>
      </div>
    </section>
  );
}
