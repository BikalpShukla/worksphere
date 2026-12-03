import type { ReactNode } from "react";
interface MetricCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon?: ReactNode;
  tone?: "indigo" | "emerald" | "amber" | "blue";
}
const tones = {
  indigo: "bg-violet-100 text-violet-700",
  emerald: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  blue: "bg-blue-100 text-blue-700",
};
export function MetricCard({
  label,
  value,
  description,
  icon,
  tone = "indigo",
}: MetricCardProps) {
  return (
    <article className="group relative min-w-0 overflow-hidden rounded-2xl border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5 shadow-[var(--ws-shadow-sm)] transition-shadow duration-200 hover:shadow-[var(--ws-shadow-md)]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[var(--ws-text-secondary)]">
            {label}
          </p>
          <p className="mt-3 break-words text-3xl font-bold tracking-tight text-[var(--ws-text)]">
            {value}
          </p>
        </div>
        {icon && (
          <div
            aria-hidden="true"
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tones[tone]}`}
          >
            {icon}
          </div>
        )}
      </div>
      {description && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--ws-text-secondary)]">
          {description}
        </p>
      )}
    </article>
  );
}
