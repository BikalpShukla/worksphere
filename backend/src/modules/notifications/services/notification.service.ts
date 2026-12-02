import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  validateId,
  parseInput,
} from "../../../shared/business/business.util";
import {
  notificationListSchema,
} from "../validations/notification.schema";
import * as repository from "../repositories/notification.repository";
function authorize(tenant: TenantContext): void {
  assertPermission(
    tenant.role,
    PERMISSIONS.NOTIFICATION_READ
  );
}
export function listNotifications(
  tenant: TenantContext,
  query: unknown
) {
  authorize(tenant);
  return repository.listNotifications(
    tenant,
    parseInput(notificationListSchema, query)
  );
}
export function getUnreadCount(
  tenant: TenantContext
) {
  authorize(tenant);
  return repository.getUnreadCount(tenant);
}
export function markAsRead(
  tenant: TenantContext,
  notificationId: unknown
) {
  authorize(tenant);
  return repository.markAsRead(
    tenant,
    validateId(notificationId)
  );
}
export function markAllAsRead(
  tenant: TenantContext
) {
  authorize(tenant);
  return repository.markAllAsRead(tenant);
}
