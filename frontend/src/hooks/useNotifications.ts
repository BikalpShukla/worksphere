"use client";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useBusinessScope } from "./useBusinessScope";
import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/services/notification.service";
import type {
  NotificationFilters,
} from "@/types/business.types";
function useNotificationScope(organizationId: string) {
  const scope = useBusinessScope();
  const key = [
    "notifications",
    scope.userId,
    scope.sessionId,
    organizationId,
  ] as const;
  const enabled =
    scope.enabled && Boolean(organizationId);
  function assertSession() {
    scope.assertSession();
    if (!enabled) {
      throw new Error("Notification scope unavailable");
    }
  }
  return {
    ...scope,
    key,
    enabled,
    assertSession,
  };
}
export function useNotifications(
  organizationId: string,
  filters: NotificationFilters = {}
) {
  const scope = useNotificationScope(organizationId);
  return useQuery({
    queryKey: [...scope.key, "list", filters],
    enabled: scope.enabled,
    retry: false,
    refetchInterval: 30000,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getNotifications(
        scope.store,
        organizationId,
        filters,
        signal
      );
    },
  });
}
export function useUnreadCount(
  organizationId: string
) {
  const scope = useNotificationScope(organizationId);
  return useQuery({
    queryKey: [...scope.key, "unread-count"],
    enabled: scope.enabled,
    retry: false,
    refetchInterval: 30000,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getUnreadCount(
        scope.store,
        organizationId,
        signal
      );
    },
  });
}
export function useMarkNotificationAsRead(
  organizationId: string
) {
  const scope = useNotificationScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (notificationId: string) => {
      scope.assertSession();
      return markNotificationAsRead(
        scope.store,
        organizationId,
        notificationId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
export function useMarkAllNotificationsAsRead(
  organizationId: string
) {
  const scope = useNotificationScope(organizationId);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: () => {
      scope.assertSession();
      return markAllNotificationsAsRead(
        scope.store,
        organizationId
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scope.key,
      });
    },
  });
}
