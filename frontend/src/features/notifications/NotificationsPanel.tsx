"use client";
import { useState } from "react";
import { Bell } from "lucide-react";
import {
  useNotifications,
  useMarkNotificationAsRead,
  useMarkAllNotificationsAsRead,
} from "@/hooks/useNotifications";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  secondaryButtonClass,
  primaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function NotificationsPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");
  const notifications = useNotifications(
    organizationId,
    {
      page,
      limit: 20,
      ...(unreadOnly ? { unreadOnly: true } : {}),
    }
  );
  const markRead = useMarkNotificationAsRead(organizationId);
  const markAll = useMarkAllNotificationsAsRead(organizationId);
  const pending = markRead.isPending || markAll.isPending;
  async function readOne(id: string) {
    if (pending) return;
    setError("");
    try {
      await markRead.mutateAsync(id);
      if (
        unreadOnly &&
        notifications.data?.items.length === 1 &&
        page > 1
      ) {
        setPage(value => value - 1);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  async function readAll() {
    if (pending) return;
    setError("");
    try {
      await markAll.mutateAsync();
      setPage(1);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  return (
    <SectionCard
      title="Notifications"
      description="Stay informed about project updates and automated alerts."
      actions={
        <button
          type="button"
          className={primaryButtonClass}
          disabled={
            pending ||
            !notifications.data ||
            notifications.data.unreadCount === 0
          }
          onClick={() => void readAll()}
        >
          Mark all as read
        </button>
      }
    >
      <div className="space-y-4">
        {error && <ErrorState message={error} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={unreadOnly}
              disabled={pending}
              onChange={event => {
                setUnreadOnly(event.target.checked);
                setPage(1);
              }}
            />
            Unread only
          </label>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-700">
            {notifications.data
              ? `${notifications.data.unreadCount} unread`
              : "Unread count unavailable"}
          </span>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={notifications.isFetching || pending}
            onClick={() => void notifications.refetch()}
          >
            Refresh
          </button>
        </div>
        {notifications.isPending && <LoadingState rows={4} />}
        {notifications.isError && (
          <ErrorState
            message={errorMessage(notifications.error)}
            onRetry={() => void notifications.refetch()}
          />
        )}
        {notifications.data && (
          <>
            {notifications.data.items.length === 0 ? (
              <EmptyState
                title={unreadOnly ? "No unread notifications" : "No notifications"}
                description="New project updates will appear here."
                icon={<Bell size={24} />}
              />
            ) : (
              <div className="space-y-3">
                {notifications.data.items.map(item => (
                  <article
                    key={item.id}
                    data-unread={!item.readAt}
                    className={`ws-notification-card rounded-xl border p-4 ${
                      item.readAt
                        ? "border-slate-200 bg-white"
                        : "border-indigo-200 bg-indigo-50/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900">
                        {item.title}
                      </h3>
                      {!item.readAt && (
                        <span className="rounded-full bg-indigo-100 px-2 py-1 text-xs text-indigo-700">
                          Unread
                        </span>
                      )}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">
                      {item.message}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <time
                        dateTime={item.createdAt}
                        className="text-xs text-slate-500"
                      >
                        {new Date(item.createdAt).toLocaleString()}
                      </time>
                      {!item.readAt && (
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          disabled={pending}
                          aria-label={`Mark ${item.title} as read`}
                          onClick={() => void readOne(item.id)}
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page <= 1 || pending}
                onClick={() => setPage(value => value - 1)}
              >
                Previous
              </button>
              <span className="text-xs text-slate-500">
                Page {page} of {Math.max(1, notifications.data.pagination.totalPages)}
              </span>
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={
                  page >= notifications.data.pagination.totalPages ||
                  pending
                }
                onClick={() => setPage(value => value + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </SectionCard>
  );
}
