"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useUnreadCount } from "@/hooks/useNotifications";
export function NotificationIndicator({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: string;
}) {
  const unread = useUnreadCount(organizationId);
  const count = unread.data?.unreadCount;
  return (
    <Link
      href={`/${workspace}/notifications`}
      aria-label={
        count === undefined
          ? "Notifications"
          : `Notifications, ${count} unread`
      }
      className="relative inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      <Bell size={18} aria-hidden="true" />
      <span className="hidden sm:inline">Notifications</span>
      {count !== undefined && count > 0 && (
        <span
          aria-hidden="true"
          className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
