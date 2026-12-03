interface AnalyticsMetricProps {
  label: string;
  value: number | string | null;
  suffix?: string;
  description?: string;
  tone?: "default" | "success" | "warning" | "danger";
}
const tones = {
  default: "text-slate-900",
  success: "text-emerald-700",
  warning: "text-amber-700",
  danger: "text-red-700",
};
export function AnalyticsMetric({
  label,
  value,
  suffix = "",
  description,
  tone = "default",
}: AnalyticsMetricProps) {
  const formatted =
    value === null
      ? "N/A"
      : typeof value === "number"
        ? value.toLocaleString(undefined, {
            maximumFractionDigits: 2,
          }) + suffix
        : value;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">
        {label}
      </p>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${tones[tone]}`}>
        {formatted}
      </p>
      {description && (
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      )}
    </div>
  );
}
