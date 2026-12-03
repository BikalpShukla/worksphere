"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useUnreadCount } from "@/hooks/useNotifications";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { canReadNotifications } from "@/features/notifications/notification-permissions";
function NotificationContent({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: string;
}) {
  const query = useUnreadCount(organizationId);
  return (
    <div className="space-y-2">
      <MetricCard
        label="Unread notifications"
        value={
          query.isPending
            ? "Loading..."
            : query.isError
              ? "Unavailable"
              : query.data?.unreadCount ?? "N/A"
        }
        description="Your unread workspace updates"
        icon={<Bell size={22} />}
        tone="amber"
      />
      <Link
        href={`/${workspace}/notifications`}
        className="inline-block text-sm font-medium text-indigo-600 hover:underline"
      >
        Open notification center
      </Link>
    </div>
  );
}
export function NotificationSummary({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: string;
}) {
  if (!canReadNotifications(workspace)) {
    return null;
  }
  return (
    <NotificationContent
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
