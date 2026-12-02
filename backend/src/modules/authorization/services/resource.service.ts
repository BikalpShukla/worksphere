import { z } from "zod";

import {
  OrganizationRole,
} from "../../../generated/prisma/enums";

import { AppError } from "../../../errors/AppError";

import {
  findProjectAccessRecord,
  findTaskAccessRecord,
} from "../repositories/resource.repository";

import {
  PERMISSIONS,
} from "../config/permissions.config";

import {
  assertPermission,
} from "./permission.service";

import type {
  TenantContext,
} from "../types/tenant-context.types";

type ResourceAction = "read" | "update";

function validateResourceId(
  resourceId: unknown
): string {
  const parsed = z.uuid().safeParse(resourceId);

  if (!parsed.success) {
    throw new AppError(
      "Invalid resource identifier",
      400,
      "INVALID_RESOURCE_ID"
    );
  }

  return parsed.data;
}

function resourceNotFound(): AppError {
  return new AppError(
    "Resource not found",
    404,
    "RESOURCE_NOT_FOUND"
  );
}

function resourceAccessDenied(): AppError {
  return new AppError(
    "Resource access denied",
    403,
    "RESOURCE_ACCESS_DENIED"
  );
}

export async function authorizeProject(
  tenant: TenantContext,
  projectId: unknown,
  action: ResourceAction
) {
  const id = validateResourceId(projectId);

  assertPermission(
    tenant.role,
    action === "read"
      ? PERMISSIONS.PROJECT_READ
      : PERMISSIONS.PROJECT_UPDATE
  );

  const project = await findProjectAccessRecord(
    tenant.organizationId,
    id,
    tenant.membershipId
  );

  if (!project) {
    throw resourceNotFound();
  }

  if (
    tenant.role ===
    OrganizationRole.ORGANIZATION_OWNER
  ) {
    return project;
  }

  if (
    tenant.role === OrganizationRole.AUDITOR &&
    action === "read"
  ) {
    return project;
  }

  const isManager =
    project.managerMembershipId ===
    tenant.membershipId;

  const isProjectMember =
    project.projectMembers.length > 0;

  if (action === "read") {
    if (isManager || isProjectMember) {
      return project;
    }
  }

  if (
    action === "update" &&
    tenant.role ===
      OrganizationRole.PROJECT_MANAGER &&
    isManager
  ) {
    return project;
  }

  throw resourceAccessDenied();
}

export async function authorizeTask(
  tenant: TenantContext,
  taskId: unknown,
  action: ResourceAction
) {
  const id = validateResourceId(taskId);

  assertPermission(
    tenant.role,
    action === "read"
      ? PERMISSIONS.TASK_READ
      : PERMISSIONS.TASK_UPDATE
  );

  const task = await findTaskAccessRecord(
    tenant.organizationId,
    id
  );

  if (!task) {
    throw resourceNotFound();
  }

  const project = await authorizeProject(
    tenant,
    task.projectId,
    "read"
  );

  if (action === "read") {
    return task;
  }

  if (
    tenant.role ===
    OrganizationRole.ORGANIZATION_OWNER
  ) {
    return task;
  }

  if (
    tenant.role ===
      OrganizationRole.PROJECT_MANAGER &&
    project.managerMembershipId ===
      tenant.membershipId
  ) {
    return task;
  }

  if (
    tenant.role === OrganizationRole.TEAM_MEMBER &&
    task.assigneeMembershipId ===
      tenant.membershipId
  ) {
    return task;
  }

  throw resourceAccessDenied();
}