export default function UserManagementLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading user management"
      className="animate-pulse"
    >
      <div className="h-3 w-16 rounded bg-white/10" />
      <div className="mt-4 h-9 w-64 rounded bg-white/10" />
      <div className="mt-8 h-96 rounded-2xl bg-card" />
      <span className="sr-only">Loading user management</span>
    </div>
  );
}
