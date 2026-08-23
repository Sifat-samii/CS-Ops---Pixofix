export default function SopLoading() {
  return (
    <section aria-busy="true" className="space-y-4">
      <div className="h-16 w-80 max-w-full animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="h-10 w-full max-w-xl animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 4 }, (_, index) => <div className="h-64 animate-pulse rounded-xl bg-white/[0.04]" key={index} />)}
      </div>
    </section>
  );
}
