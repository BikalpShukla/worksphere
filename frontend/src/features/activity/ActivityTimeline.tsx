"use client";
import { Activity } from "lucide-react";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { EmptyState } from "@/components/feedback/EmptyState";
interface ActivityItem {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  actorMembershipId: string | null;
  createdAt: string;
}
export function ActivityTimeline({
  items,
  title = "Activity timeline",
}: {
  items: ActivityItem[];
  title?: string;
}) {
  return (
    <SectionCard
      title={title}
      description="Track changes and collaboration history."
    >
      {items.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Recorded changes will appear here."
          icon={<Activity size={24} />}
        />
      ) : (
        <ol className="ws-activity-timeline ml-3 space-y-5 border-l">
          {items.map(item => (
            <li key={item.id} className="relative pl-6">
              <span
                aria-hidden="true"
                className="absolute -left-3 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-indigo-600"
              >
                <Activity size={13} />
              </span>
              <p className="break-words text-sm font-semibold text-slate-800">
                {item.eventType.replace(/[._-]+/g, " ")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {item.entityType}
                {" | "}
                {item.actorMembershipId
                  ? `Member ${item.actorMembershipId.slice(0, 8)}`
                  : "System"}
              </p>
              <time
                dateTime={item.createdAt}
                className="mt-1 block text-xs text-slate-500"
              >
                {new Date(item.createdAt).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}
