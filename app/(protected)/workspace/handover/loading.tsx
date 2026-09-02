export default function HandoverLoading() {
  return (
    <section
      aria-busy="true"
      className="flex h-[calc(100dvh-var(--header))] min-h-0 overflow-hidden border-b border-border bg-surface"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center border-b border-border px-4">
          <div className="h-5 w-48 animate-pulse rounded bg-white/[0.04]" />
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="min-h-0 flex-1 border-r border-border p-3">
            <div className="h-4 w-24 animate-pulse rounded bg-white/[0.04]" />
            <div className="mt-4 h-10 animate-pulse rounded-md bg-white/[0.03]" />
            <div className="mt-2 h-10 animate-pulse rounded-md bg-white/[0.03]" />
            <div className="mt-2 h-10 animate-pulse rounded-md bg-white/[0.03]" />
          </div>
          <div className="w-[22.5rem] shrink-0 p-3">
            <div className="h-4 w-16 animate-pulse rounded bg-white/[0.04]" />
            <div className="mt-4 h-16 animate-pulse rounded-md bg-white/[0.03]" />
          </div>
        </div>
      </div>
    </section>
  );
}
