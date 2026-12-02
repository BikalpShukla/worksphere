import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
  authorizeProject,
} from "../../authorization/services/resource.service";
import {
  validateId,
  parseInput,
  handleDatabaseError,
} from "../../../shared/business/business.util";
import {
  idempotencyKeySchema,
} from "../../tasks/validations/task.schema";
import {
  createWorkflowSchema,
  updateWorkflowSchema,
  workflowListSchema,
} from "../validations/workflow.schema";
import * as repository from "../repositories/workflow.repository";
export async function listWorkflows(
  tenant: TenantContext,
  projectId: unknown,
  query: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.WORKFLOW_READ
  );
  const pid = validateId(projectId);
  await authorizeProject(tenant, pid, "read");
  return repository.listWorkflows(
    tenant,
    pid,
    parseInput(workflowListSchema, query)
  );
}
export async function findWorkflow(
  tenant: TenantContext,
  projectId: unknown,
  workflowId: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.WORKFLOW_READ
  );
  const pid = validateId(projectId);
  await authorizeProject(tenant, pid, "read");
  return repository.findWorkflow(
    tenant,
    pid,
    validateId(workflowId)
  );
}
export async function createWorkflow(
  tenant: TenantContext,
  projectId: unknown,
  body: unknown,
  key: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.WORKFLOW_MANAGE
  );
  const pid = validateId(projectId);
  await authorizeProject(tenant, pid, "update");
  try {
    return await repository.createWorkflow(
      tenant,
      pid,
      parseInput(createWorkflowSchema, body),
      parseInput(idempotencyKeySchema, key)
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function updateWorkflow(
  tenant: TenantContext,
  projectId: unknown,
  workflowId: unknown,
  body: unknown,
  key: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.WORKFLOW_MANAGE
  );
  const pid = validateId(projectId);
  await authorizeProject(tenant, pid, "update");
  try {
    return await repository.updateWorkflow(
      tenant,
      pid,
      validateId(workflowId),
      parseInput(updateWorkflowSchema, body),
      parseInput(idempotencyKeySchema, key)
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
