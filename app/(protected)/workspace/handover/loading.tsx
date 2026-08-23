export default function HandoverLoading() {
  return (
    <section aria-busy="true" className="space-y-4">
      <div className="h-16 w-80 max-w-full animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-96 animate-pulse rounded-xl bg-white/[0.04]" />
        <div className="h-96 animate-pulse rounded-xl bg-white/[0.04]" />
      </div>
    </section>
  );
}
