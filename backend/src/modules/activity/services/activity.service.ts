import { AppError } from "../../../errors/AppError";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
  authorizeProject,
  authorizeTask,
} from "../../authorization/services/resource.service";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  validateId,
  parseInput,
} from "../../../shared/business/business.util";
import {
  activityListSchema,
} from "../validations/activity.schema";
import * as repository from "../repositories/activity.repository";
export async function listProjectActivity(
  tenant: TenantContext,
  projectId: unknown,
  query: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.ACTIVITY_READ
  );
  const pid = validateId(projectId);
  await authorizeProject(tenant, pid, "read");
  return repository.listActivity(
    tenant.organizationId,
    pid,
    parseInput(activityListSchema, query)
  );
}
export async function listTaskActivity(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  query: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.ACTIVITY_READ
  );
  const pid = validateId(projectId);
  const tid = validateId(taskId);
  const task = await authorizeTask(
    tenant, tid, "read"
  );
  if (
    task.projectId.toLowerCase() !== pid.toLowerCase()
  ) {
    throw new AppError(
      "Task not found",
      404,
      "TASK_NOT_FOUND"
    );
  }
  return repository.listActivity(
    tenant.organizationId,
    pid,
    parseInput(activityListSchema, query),
    tid
  );
}
