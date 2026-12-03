import type { CycleTime } from "../analytics.schemas";
import { AnalyticsMetric } from "../components/AnalyticsMetric";
import { BarChart } from "../components/BarChart";
export function CycleTimeReport({
  data,
}: {
  data: CycleTime;
}) {
  const items = [
    { label: "Minimum", value: data.minimum_hours },
    { label: "Average", value: data.average_hours },
    { label: "Maximum", value: data.maximum_hours },
  ].flatMap(item =>
    item.value === null
      ? []
      : [{ label: item.label, value: item.value }]
  );
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnalyticsMetric
          label="Completed tasks"
          value={data.completed_tasks}
        />
        <AnalyticsMetric
          label="Measured tasks"
          value={data.measured_tasks}
        />
        <AnalyticsMetric
          label="Measurement coverage"
          value={
            data.completed_tasks > 0
              ? data.measured_tasks / data.completed_tasks * 100
              : null
          }
          suffix="%"
        />
        <AnalyticsMetric
          label="Average cycle time"
          value={data.average_hours}
          suffix=" h"
        />
        <AnalyticsMetric
          label="Minimum cycle time"
          value={data.minimum_hours}
          suffix=" h"
        />
        <AnalyticsMetric
          label="Maximum cycle time"
          value={data.maximum_hours}
          suffix=" h"
        />
      </div>
      {items.length > 0 ? (
        <BarChart
          title="Task completion duration"
          items={items}
          suffix=" h"
        />
      ) : (
        <p className="rounded-xl border border-slate-200 p-5 text-sm text-slate-500">
          No measurable completion durations are available.
        </p>
      )}
      <p className="text-xs text-slate-500">
        Cycle time measures elapsed hours from task creation to completion.
        It does not represent active working hours.
      </p>
    </div>
  );
}
