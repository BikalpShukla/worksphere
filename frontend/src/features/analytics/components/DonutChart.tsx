interface DonutChartProps {
  label: string;
  value: number | null;
}
export function DonutChart({
  label,
  value,
}: DonutChartProps) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const percentage =
    value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <figure className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-6">
      <svg
        viewBox="0 0 120 120"
        className="h-40 w-40"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="12"
        />
        {value !== null && (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#4f46e5"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${circumference * percentage / 100} ${circumference}`}
            transform="rotate(-90 60 60)"
          />
        )}
        <text
          x="60"
          y="60"
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-slate-900 text-lg font-semibold"
        >
          {value === null ? "N/A" : `${percentage.toFixed(1)}%`}
        </text>
      </svg>
      <figcaption className="mt-3 text-center text-sm font-medium text-slate-600">
        {label}: {value === null ? "Not available" : `${percentage}%`}
      </figcaption>
    </figure>
  );
}
