interface ProgressBarProps {
  value: number;
  label?: string;
  showPercentage?: boolean;
}
export function ProgressBar({
  value,
  label = "Progress",
  showPercentage = true,
}: ProgressBarProps) {
  const progress = Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : 0;
  return (
    <div className="w-full space-y-2">
      {showPercentage && (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600">
            {label}
          </span>
          <span className="font-semibold text-slate-900">
            {Math.round(progress)}%
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="h-2 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-indigo-600 motion-safe:transition-all motion-safe:duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
