export default function WorkspaceSectionLoading() {
  return (
    <section className="space-y-4" aria-busy="true">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-white/[0.04]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            className="h-16 animate-pulse rounded-xl bg-white/[0.04]"
            key={index}
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-xl bg-white/[0.04]" />
    </section>
  );
}
