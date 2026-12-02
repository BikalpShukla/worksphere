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
import * as repository from "../repositories/project.repository";
import {
  createProjectSchema,
  updateProjectSchema,
  projectMemberSchema,
  projectListSchema,
} from "../validations/project.schema";
export function listProjects(
  tenant: TenantContext,
  query: unknown
) {
  assertPermission(tenant.role, PERMISSIONS.PROJECT_READ);
  return repository.listProjects(
    tenant,
    parseInput(projectListSchema, query)
  );
}
export async function getProject(
  tenant: TenantContext,
  projectId: unknown
) {
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "read");
  const project = await repository.findProject(
    tenant.organizationId,
    id
  );
  if (!project) {
    throw new AppError(
      "Project not found", 404, "PROJECT_NOT_FOUND"
    );
  }
  return project;
}
export async function createProject(
  tenant: TenantContext,
  input: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.PROJECT_CREATE
  );
  const data = parseInput(createProjectSchema, input);
  try {
    return await repository.createProject(tenant, data);
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function updateProject(
  tenant: TenantContext,
  projectId: unknown,
  input: unknown
) {
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "update");
  const data = parseInput(updateProjectSchema, input);
  try {
    return await repository.updateProject(
      tenant, id, data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function listProjectMembers(
  tenant: TenantContext,
  projectId: unknown
) {
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "read");
  return repository.listProjectMembers(
    tenant.organizationId, id
  );
}
export async function addProjectMember(
  tenant: TenantContext,
  projectId: unknown,
  input: unknown
) {
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "update");
  const data = parseInput(projectMemberSchema, input);
  try {
    return await repository.addProjectMember(
      tenant, id, data.membershipId
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function removeProjectMember(
  tenant: TenantContext,
  projectId: unknown,
  membershipId: unknown
) {
  const id = validateId(projectId);
  const memberId = validateId(membershipId);
  await authorizeProject(tenant, id, "update");
  try {
    await repository.removeProjectMember(
      tenant, id, memberId
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
