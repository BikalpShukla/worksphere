export function LoadingState({
  rows = 4,
}: {
  rows?: number;
}) {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Loading content</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-xl border border-slate-100 p-4 motion-safe:animate-pulse"
        >
          <div className="h-10 w-10 shrink-0 rounded-lg bg-slate-200" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded bg-slate-200" />
            <div className="h-3 w-2/3 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
