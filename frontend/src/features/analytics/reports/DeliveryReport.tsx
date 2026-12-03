import type { Delivery } from "../analytics.schemas";
import { AnalyticsMetric } from "../components/AnalyticsMetric";
import { BarChart } from "../components/BarChart";
import { DonutChart } from "../components/DonutChart";
export function DeliveryReport({
  data,
}: {
  data: Delivery;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnalyticsMetric
          label="Completed tasks"
          value={data.completed_tasks}
        />
        <AnalyticsMetric
          label="Completed with deadline"
          value={data.completed_with_deadline}
        />
        <AnalyticsMetric
          label="On-time completions"
          value={data.on_time_completed_tasks}
          tone="success"
        />
        <AnalyticsMetric
          label="Late completions"
          value={data.late_completed_tasks}
          tone="warning"
        />
        <AnalyticsMetric
          label="Overdue unfinished tasks"
          value={data.overdue_tasks}
          tone="danger"
        />
        <AnalyticsMetric
          label="On-time delivery rate"
          value={data.on_time_delivery_rate}
          suffix="%"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DonutChart
          label="On-time delivery"
          value={data.on_time_delivery_rate}
        />
        <BarChart
          title="Delivery outcomes"
          items={[
            {
              label: "On time",
              value: data.on_time_completed_tasks,
              color: "bg-emerald-500",
            },
            {
              label: "Completed late",
              value: data.late_completed_tasks,
              color: "bg-amber-500",
            },
            {
              label: "Currently overdue",
              value: data.overdue_tasks,
              color: "bg-red-500",
            },
          ]}
        />
      </div>
      <p className="text-xs text-slate-500">
        On-time delivery rate includes completed tasks with deadlines only.
        Unfinished overdue tasks are reported separately.
      </p>
    </div>
  );
}
