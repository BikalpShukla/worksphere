import { AppError } from "../../../errors/AppError";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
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
  idempotencyKeySchema,
} from "../../tasks/validations/task.schema";
import {
  createCommentSchema,
  commentListSchema,
} from "../validations/comment.schema";
import * as repository from "../repositories/comment.repository";
async function validateScope(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown
) {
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
  return { pid, tid };
}
export async function listComments(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  query: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.COMMENT_READ
  );
  const { tid } = await validateScope(
    tenant, projectId, taskId
  );
  return repository.listComments(
    tenant,
    tid,
    parseInput(commentListSchema, query)
  );
}
export async function createComment(
  tenant: TenantContext,
  projectId: unknown,
  taskId: unknown,
  body: unknown,
  key: unknown
) {
  assertPermission(
    tenant.role, PERMISSIONS.COMMENT_CREATE
  );
  const { pid, tid } = await validateScope(
    tenant, projectId, taskId
  );
  const input = parseInput(createCommentSchema, body);
  const idempotencyKey = parseInput(
    idempotencyKeySchema, key
  );
  try {
    return await repository.createComment(
      tenant, pid, tid, input, idempotencyKey
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
