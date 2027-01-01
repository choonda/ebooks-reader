export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2 border-b border-[var(--border-subtle)] pb-6">
        <div className="h-8 w-48 rounded-lg bg-[var(--bg-surface)]" />
        <div className="h-4 w-80 max-w-full rounded-md bg-[var(--bg-surface)]" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          />
        ))}
      </div>
    </div>
  );
}
