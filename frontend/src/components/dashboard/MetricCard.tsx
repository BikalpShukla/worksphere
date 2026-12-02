import type { ReactNode } from "react";
interface MetricCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon?: ReactNode;
  tone?: "indigo" | "emerald" | "amber" | "blue";
}
const tones = {
  indigo: "bg-indigo-50 text-indigo-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  blue: "bg-blue-50 text-blue-600",
};
export function MetricCard({
  label,
  value,
  description,
  icon,
  tone = "indigo",
}: MetricCardProps) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">
            {label}
          </p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        {icon && (
          <div
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
          >
            {icon}
          </div>
        )}
      </div>
      {description && (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      )}
    </article>
  );
}
