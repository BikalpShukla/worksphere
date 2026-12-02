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
  handleDatabaseError,
} from "../../../shared/business/business.util";
import {
  createTaskSchema,
  updateTaskSchema,
  taskListSchema,
  idempotencyKeySchema,
} from "../validations/task.schema";
import * as repository from "../repositories/task.repository";
async function assertScopedTask(
  tenant: TenantContext,
  projectId: string,
  taskId: string,
  action: "read" | "update"
) {
  const task = await authorizeTask(
    tenant, taskId, action
  );
  if (
    task.projectId.toLowerCase() !==
    projectId.toLowerCase()
  ) {
    throw new AppError(
      "Task not found",
      404,
      "TASK_NOT_FOUND"
    );
  }
}
export async function listTasks(
  tenant: TenantContext,
  projectId: unknown,
  query: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.TASK_READ
  );
  const id = validateId(projectId);
  await authorizeProject(tenant, id, "read");
  return repository.listTasks(
    tenant,
    id,
    parseInput(taskListSchema, query)
  );
}
export async function getTask(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown
) {
  const pid = validateId(projectId);
  const tid = validateId(taskId);
  await assertScopedTask(
    tenant, pid, tid, "read"
  );
  const task = await repository.findTask(
    tenant.organizationId, pid, tid
  );
  if (!task) {
    throw new AppError(
      "Task not found",
      404,
      "TASK_NOT_FOUND"
    );
  }
  return task;
}
export async function createTask(
  tenant: TenantContext,
  projectId: unknown,
  input: unknown,
  key: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.TASK_CREATE
  );
  const pid = validateId(projectId);
  await authorizeProject(tenant, pid, "update");
  const data = parseInput(createTaskSchema, input);
  const idempotencyKey = parseInput(
    idempotencyKeySchema, key
  );
  try {
    return await repository.createTask(
      tenant, pid, data, idempotencyKey
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function updateTask(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  input: unknown,
  key: unknown
) {
  const pid = validateId(projectId);
  const tid = validateId(taskId);
  await assertScopedTask(
    tenant, pid, tid, "update"
  );
  const data = parseInput(updateTaskSchema, input);
  const idempotencyKey = parseInput(
    idempotencyKeySchema, key
  );
  try {
    return await repository.updateTask(
      tenant, pid, tid, data, idempotencyKey
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
