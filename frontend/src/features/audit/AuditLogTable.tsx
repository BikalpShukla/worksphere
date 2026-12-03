import { z } from "zod";
import { auditEventSchema } from "@/types/business.types";
type AuditEvent = z.infer<typeof auditEventSchema>;
function OutcomeBadge({
  outcome,
}: {
  outcome: AuditEvent["outcome"];
}) {
  const styles = {
    SUCCESS: "bg-emerald-50 text-emerald-700",
    FAILURE: "bg-red-50 text-red-700",
    DENIED: "bg-amber-50 text-amber-700",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[outcome]}`}
    >
      {outcome}
    </span>
  );
}
export function AuditLogTable({
  events,
}: {
  events: AuditEvent[];
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="ws-audit-table w-full text-left text-sm">
        <caption className="sr-only">
          Organization audit events
        </caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {[
              "Action",
              "Actor",
              "Resource",
              "Outcome",
              "Timestamp",
              "Request ID",
            ].map(label => (
              <th
                key={label}
                scope="col"
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {events.map(event => (
            <tr
              key={event.id}
              className="align-top hover:bg-slate-50"
            >
              <td className="px-4 py-4">
                <p className="break-all font-medium text-slate-900">
                  {event.action}
                </p>
              </td>
              <td className="px-4 py-4">
                <p className="max-w-48 break-all font-mono text-xs text-slate-700">
                  {event.actorUserId ?? "System"}
                </p>
                {event.actorMembershipId && (
                  <p className="mt-1 max-w-48 break-all text-xs text-slate-500">
                    Membership: {event.actorMembershipId}
                  </p>
                )}
              </td>
              <td className="px-4 py-4">
                <p className="font-medium text-slate-700">
                  {event.resourceType ?? "Not specified"}
                </p>
                {event.resourceId && (
                  <p className="mt-1 max-w-48 break-all font-mono text-xs text-slate-500">
                    {event.resourceId}
                  </p>
                )}
              </td>
              <td className="px-4 py-4">
                <OutcomeBadge outcome={event.outcome} />
              </td>
              <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
                <time dateTime={event.createdAt}>
                  {new Date(event.createdAt).toLocaleString()}
                </time>
              </td>
              <td className="px-4 py-4">
                <span className="max-w-48 break-all font-mono text-xs text-slate-500">
                  {event.requestId ?? "N/A"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
