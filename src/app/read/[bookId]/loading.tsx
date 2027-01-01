export default function ReaderLoading() {
  return (
    <div className="flex h-dvh w-full flex-col bg-[var(--bg-canvas)]">
      <div className="h-13 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4" />
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-2xl space-y-4 animate-pulse">
          <div className="h-7 w-2/5 rounded-md bg-[var(--bg-surface)]" />
          <div className="h-4 w-full rounded bg-[var(--bg-surface)]" />
          <div className="h-4 w-11/12 rounded bg-[var(--bg-surface)]" />
          <div className="h-4 w-5/6 rounded bg-[var(--bg-surface)]" />
          <div className="h-4 w-full rounded bg-[var(--bg-surface)]" />
        </div>
      </div>
    </div>
  );
}
