export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading TUUO CS Ops"
      className="flex min-h-screen items-center justify-center px-6"
    >
      <div className="ui-panel w-full max-w-md animate-pulse p-8">
        <div className="mb-3 h-4 w-24 rounded bg-accent/20" />
        <div className="mb-8 h-9 w-56 rounded bg-white/10" />
        <div className="mb-5 h-12 rounded-lg bg-surface" />
        <div className="mb-5 h-12 rounded-lg bg-surface" />
        <div className="h-12 rounded-lg bg-accent/20" />
      </div>
      <span className="sr-only">Loading</span>
    </main>
  );
}
