import type { ProjectHealth } from "../analytics.schemas";
import { AnalyticsMetric } from "../components/AnalyticsMetric";
import { BarChart } from "../components/BarChart";
import { DonutChart } from "../components/DonutChart";
export function ProjectHealthReport({
  data,
}: {
  data: ProjectHealth;
}) {
  const summary = data.summary;
  const riskTone =
    data.risk_level === "HIGH"
      ? "danger"
      : data.risk_level === "MEDIUM"
        ? "warning"
        : data.risk_level === "LOW"
          ? "success"
          : "default";
  return (
    <div className="space-y-5">
      {data.risk_level === "NO_DATA" && (
        <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">
          No task data is available for this project.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AnalyticsMetric
          label="Project risk"
          value={data.risk_level.replaceAll("_", " ")}
          tone={riskTone}
        />
        <AnalyticsMetric
          label="Total tasks"
          value={summary.total_tasks}
        />
        <AnalyticsMetric
          label="Completed tasks"
          value={summary.completed_tasks}
          tone="success"
        />
        <AnalyticsMetric
          label="Overdue tasks"
          value={summary.overdue_tasks}
          tone="danger"
        />
        <AnalyticsMetric
          label="Blocked tasks"
          value={summary.blocked_tasks}
          tone="warning"
        />
        <AnalyticsMetric
          label="Overdue rate"
          value={data.overdue_rate}
          suffix="%"
          tone="danger"
          description="Percentage of active tasks"
        />
        <AnalyticsMetric
          label="Blocked rate"
          value={data.blocked_rate}
          suffix="%"
          tone="warning"
          description="Percentage of active tasks"
        />
        <AnalyticsMetric
          label="Unassigned tasks"
          value={summary.unassigned_tasks}
        />
        <AnalyticsMetric
          label="Activity events"
          value={summary.total_activity_events}
        />
        <AnalyticsMetric
          label="Average completion time"
          value={summary.average_completion_hours}
          suffix=" h"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DonutChart
          label="Task completion rate"
          value={
            summary.total_tasks === summary.cancelled_tasks
              ? null
              : summary.completion_rate
          }
        />
        <BarChart
          title="Task status distribution"
          items={[
            { label: "To do", value: summary.todo_tasks, color: "bg-slate-400" },
            { label: "In progress", value: summary.in_progress_tasks },
            { label: "In review", value: summary.in_review_tasks, color: "bg-blue-500" },
            { label: "Blocked", value: summary.blocked_tasks, color: "bg-red-500" },
            { label: "Completed", value: summary.completed_tasks, color: "bg-emerald-500" },
            { label: "Cancelled", value: summary.cancelled_tasks, color: "bg-slate-500" },
          ]}
        />
      </div>
      <p className="text-xs text-slate-500">
        Reporting date: {summary.as_of_date}. Completion rate excludes
        cancelled tasks.
      </p>
    </div>
  );
}
