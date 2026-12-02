import { z } from "zod";
import type { AppStore } from "@/store";
import {
  businessRequest,
  organizationPath,
  queryString,
} from "@/lib/business-api";
import {
  notificationListSchema,
  notificationFiltersSchema,
  type NotificationFilters,
} from "@/types/business.types";
function notificationsPath(organizationId: string) {
  return `${organizationPath(organizationId)}/notifications`;
}
export function getNotifications(
  store: AppStore,
  organizationId: string,
  filters: NotificationFilters = {},
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    `${notificationsPath(organizationId)}${queryString(notificationFiltersSchema.parse(filters))}`,
    notificationListSchema,
    { signal }
  );
}
export function getUnreadCount(
  store: AppStore,
  organizationId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    `${notificationsPath(organizationId)}/unread-count`,
    z.object({
      unreadCount: z.number().int().nonnegative(),
    }),
    { signal }
  );
}
export function markNotificationAsRead(
  store: AppStore,
  organizationId: string,
  notificationId: string
) {
  return businessRequest(
    store,
    `${notificationsPath(organizationId)}/${z.uuid().parse(notificationId)}/read`,
    z.object({
      id: z.uuid(),
      readAt: z.string(),
    }),
    { method: "PATCH" }
  );
}
export function markAllNotificationsAsRead(
  store: AppStore,
  organizationId: string
) {
  return businessRequest(
    store,
    `${notificationsPath(organizationId)}/read-all`,
    z.object({
      updatedCount: z.number().int().nonnegative(),
    }),
    { method: "PATCH" }
  );
}
