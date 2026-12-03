import { SectionCard } from "@/components/dashboard/SectionCard";
interface ProjectStatusChartProps {
  total?: number;
  inProgress?: number;
  completed?: number;
  onHold?: number;
}
export function ProjectStatusChart({
  total,
  inProgress,
  completed,
  onHold,
}: ProjectStatusChartProps) {
  const available =
    total !== undefined &&
    inProgress !== undefined &&
    completed !== undefined &&
    onHold !== undefined &&
    inProgress + completed + onHold <= total;
  const segments = available
    ? [
        {
          label: "In progress",
          value: inProgress,
          color: "#6941e8",
        },
        {
          label: "Completed",
          value: completed,
          color: "#10b981",
        },
        {
          label: "On hold",
          value: onHold,
          color: "#f59e0b",
        },
        {
          label: "Other statuses",
          value: total - inProgress - completed - onHold,
          color: "#cbd5e1",
        },
      ]
    : [];
  const stops = segments.map((segment, index) => {
    const start = segments
      .slice(0, index)
      .reduce((sum, item) => sum + item.value, 0);
    const end = start + segment.value;
    const denominator = total || 1;
    return `${segment.color} ${(start / denominator) * 100}% ${(end / denominator) * 100}%`;
  });
  const background =
    available && total > 0
      ? `conic-gradient(${stops.join(", ")})`
      : "#e7e8f0";
  return (
    <SectionCard
      title="Project status"
      description="Distribution of accessible projects"
    >
      {!available ? (
        <p role="status" className="py-12 text-center text-sm text-slate-500">
          Project distribution is temporarily unavailable.
        </p>
      ) : (
        <div className="flex flex-col items-center gap-7 py-3">
          <div
            aria-hidden="true"
            className="relative flex h-44 w-44 items-center justify-center rounded-full"
            style={{ background }}
          >
            <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-[var(--ws-surface)]">
              <span className="text-3xl font-bold text-[var(--ws-text)]">
                {total}
              </span>
              <span className="mt-1 text-xs text-[var(--ws-text-secondary)]">
                Total projects
              </span>
            </div>
          </div>
          <p className="sr-only">
            Total projects: {total}
          </p>
          <div className="w-full space-y-3">
            {segments.map((segment) => (
              <div
                key={segment.label}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: segment.color }}
                  />
                  <span className="text-[var(--ws-text-secondary)]">
                    {segment.label}
                  </span>
                </div>
                <span className="font-semibold tabular-nums">
                  {segment.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
