export default function WorkspaceSectionLoading() {
  return (
    <section className="space-y-4" aria-busy="true">
      <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_32rem]">
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-xl bg-white/[0.04]" />
          {Array.from({ length: 3 }, (_, index) => (
            <div
              className="h-16 animate-pulse rounded-xl bg-white/[0.04]"
              key={index}
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-white/[0.04]" />
      </div>
    </section>
  );
}
