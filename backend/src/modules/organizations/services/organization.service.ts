import { AppError } from "../../../errors/AppError";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import * as repository from "../repositories/organization.repository";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from "../validations/organization.schema";
export function listOrganizations(userId: string) {
  return repository.findUserOrganizations(userId);
}
export async function createOrganization(
  userId: string,
  input: unknown
) {
  const parsed = createOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      "Invalid organization data",
      400,
      "INVALID_ORGANIZATION_DATA"
    );
  }
  try {
    return await repository.createOrganization(
      userId,
      parsed.data
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "Organization slug already exists",
        409,
        "ORGANIZATION_SLUG_EXISTS"
      );
    }
    throw error;
  }
}
export async function getOrganization(
  tenant: TenantContext
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.ORGANIZATION_READ
  );
  const organization = await repository.findOrganization(
    tenant.organizationId
  );
  if (!organization) {
    throw new AppError(
      "Organization not found",
      404,
      "ORGANIZATION_NOT_FOUND"
    );
  }
  return organization;
}
export async function updateOrganization(
  tenant: TenantContext,
  input: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.ORGANIZATION_MANAGE
  );
  const parsed = updateOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      "Invalid organization data",
      400,
      "INVALID_ORGANIZATION_DATA"
    );
  }
  return repository.updateOrganization(
    tenant.organizationId,
    parsed.data
  );
}
