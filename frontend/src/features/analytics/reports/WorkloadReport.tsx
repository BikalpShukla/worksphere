import type { Workload } from "../analytics.schemas";
import { AnalyticsMetric } from "../components/AnalyticsMetric";
import { BarChart } from "../components/BarChart";
export function WorkloadReport({
  data,
  memberNames = {},
}: {
  data: Workload;
  memberNames?: Record<string, string>;
}) {
  const members = [...data.members].sort(
    (a, b) =>
      b.active_tasks - a.active_tasks ||
      a.membership_id.localeCompare(b.membership_id)
  );
  const nameOf = (id: string) =>
    memberNames[id] ?? `Member ${id.slice(0, 8)}`;
  const activeTasks = members.reduce(
    (total, member) => total + member.active_tasks,
    0
  );
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <AnalyticsMetric
          label="Reported members"
          value={data.total_members}
        />
        <AnalyticsMetric
          label="Assigned active tasks"
          value={activeTasks}
        />
        <AnalyticsMetric
          label="Unassigned active tasks"
          value={data.unassigned_active_tasks}
          tone="warning"
        />
      </div>
      {members.length === 0 ? (
        <p className="rounded-xl border border-slate-200 p-5 text-sm text-slate-500">
          No member workload data available.
        </p>
      ) : (
        <>
          <BarChart
            title="Active workload - top 10 members"
            items={members.slice(0, 10).map(member => ({
              label: `${nameOf(member.membership_id)} (${member.membership_id.slice(0, 8)})`,
              value: member.active_tasks,
            }))}
          />
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <caption className="sr-only">
                Project member workload
              </caption>
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {[
                    "Member",
                    "Total",
                    "Active",
                    "Completed",
                    "Overdue",
                    "Blocked",
                    "Activity",
                  ].map(label => (
                    <th key={label} scope="col" className="px-4 py-3 font-medium">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {members.map(member => (
                  <tr key={member.membership_id}>
                    <th scope="row" className="px-4 py-3 font-medium">
                      {nameOf(member.membership_id)}
                    </th>
                    <td className="px-4 py-3">{member.total_tasks}</td>
                    <td className="px-4 py-3">{member.active_tasks}</td>
                    <td className="px-4 py-3 text-emerald-700">{member.completed_tasks}</td>
                    <td className="px-4 py-3 text-red-700">{member.overdue_tasks}</td>
                    <td className="px-4 py-3 text-amber-700">{member.blocked_tasks}</td>
                    <td className="px-4 py-3">{member.activity_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
