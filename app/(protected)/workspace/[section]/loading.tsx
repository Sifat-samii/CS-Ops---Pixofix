export default function WorkspaceSectionLoading() {
  return (
    <section className="space-y-4" aria-busy="true">
      <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="h-40 animate-pulse rounded-xl bg-white/[0.04]" />
      {Array.from({ length: 4 }, (_, index) => (
        <div
          className="h-16 animate-pulse rounded-xl bg-white/[0.04]"
          key={index}
        />
      ))}
    </section>
  );
}
