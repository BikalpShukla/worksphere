import { AppError } from "../../../errors/AppError";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
  authorizeProject,
} from "../../authorization/services/resource.service";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  validateId,
  parseInput,
  handleDatabaseError,
} from "../../../shared/business/business.util";
import * as repository from "../repositories/milestone.repository";
import {
  createMilestoneSchema,
  updateMilestoneSchema,
} from "../validations/milestone.schema";
export async function listMilestones(
  tenant: TenantContext,
  projectId: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.MILESTONE_READ
  );
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "read");
  return repository.listMilestones(
    tenant.organizationId, id
  );
}
export async function getMilestone(
  tenant: TenantContext,
  projectId: unknown,
  milestoneId: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.MILESTONE_READ
  );
  const id = validateId(projectId);
  const mid = validateId(milestoneId);
  await authorizeProject(tenant, id, "read");
  const milestone = await repository.findMilestone(
    tenant.organizationId, id, mid
  );
  if (!milestone) {
    throw new AppError(
      "Milestone not found",
      404,
      "MILESTONE_NOT_FOUND"
    );
  }
  return milestone;
}
export async function createMilestone(
  tenant: TenantContext,
  projectId: unknown,
  input: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.MILESTONE_MANAGE
  );
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "update");
  const data = parseInput(createMilestoneSchema, input);
  try {
    return await repository.createMilestone(
      tenant, id, data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function updateMilestone(
  tenant: TenantContext,
  projectId: unknown,
  milestoneId: unknown,
  input: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.MILESTONE_MANAGE
  );
  const id = validateId(projectId);
  const mid = validateId(milestoneId);
  await authorizeProject(tenant, id, "update");
  const data = parseInput(updateMilestoneSchema, input);
  try {
    return await repository.updateMilestone(
      tenant, id, mid, data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
