import type { OrganizationRole } from "../../../generated/prisma/enums";
import { AppError } from "../../../errors/AppError";
import { ROLE_PERMISSIONS } from "../config/role-permissions.config";
import type { Permission } from "../config/permissions.config";

export function getRolePermissions(
  role: OrganizationRole
): readonly Permission[] {
  if (!Object.hasOwn(ROLE_PERMISSIONS, role)) {
    return [];
  }

  return ROLE_PERMISSIONS[role];
}

export function hasPermission(
  role: OrganizationRole,
  permission: Permission
): boolean {
  return getRolePermissions(role).includes(permission);
}

export function hasAllPermissions(
  role: OrganizationRole,
  permissions: readonly Permission[]
): boolean {
  return (
    permissions.length > 0 &&
    permissions.every((permission) =>
      hasPermission(role, permission)
    )
  );
}

export function hasAnyPermission(
  role: OrganizationRole,
  permissions: readonly Permission[]
): boolean {
  return permissions.some((permission) =>
    hasPermission(role, permission)
  );
}

export function assertPermission(
  role: OrganizationRole,
  permission: Permission
): void {
  if (!hasPermission(role, permission)) {
    throw new AppError(
      "You do not have permission to perform this action",
      403,
      "INSUFFICIENT_PERMISSIONS"
    );
  }
}