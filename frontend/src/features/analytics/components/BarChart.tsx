interface BarChartItem {
  label: string;
  value: number;
  color?: string;
}
interface BarChartProps {
  title: string;
  items: BarChartItem[];
  suffix?: string;
}
export function BarChart({
  title,
  items,
  suffix = "",
}: BarChartProps) {
  const max = items.reduce(
    (largest, item) => Math.max(largest, item.value),
    0
  );
  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-5">
      <figcaption className="mb-5 text-sm font-semibold text-slate-900">
        {title}
      </figcaption>
      {max === 0 && (
        <p className="mb-4 text-sm text-slate-500">
          No recorded values.
        </p>
      )}
      <div className="space-y-4">
        {items.map(item => (
          <div key={item.label}>
            <div className="mb-1.5 flex justify-between gap-4 text-sm">
              <span className="text-slate-600">{item.label}</span>
              <span className="font-medium tabular-nums text-slate-900">
                {item.value.toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })}
                {suffix}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                aria-hidden="true"
                className={`h-full rounded-full ${item.color ?? "bg-indigo-500"}`}
                style={{
                  width: `${max > 0 ? item.value / max * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}
