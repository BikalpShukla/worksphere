import type { AppStore } from "@/store";
import {
  businessRequest,
  projectPath,
  taskPath,
  queryString,
} from "@/lib/business-api";
import {
  taskSchema,
  paginatedSchema,
  type TaskStatus,
  type TaskPriority,
} from "@/types/business.types";
export interface TaskFilters {
  page?: number;
  limit?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
  search?: string;
  assigneeMembershipId?: string;
  milestoneId?: string;
  parentTaskId?: string;
}
export function getTasks(
  store: AppStore,
  organizationId: string,
  projectId: string,
  filters: TaskFilters = {},
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    `${projectPath(organizationId, projectId)}/tasks${queryString({...filters})}`,
    paginatedSchema(taskSchema),
    { signal }
  );
}
export function getTask(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    taskPath(organizationId, projectId, taskId),
    taskSchema,
    { signal }
  );
}
import {
  createTaskSchema,
  updateTaskSchema,
  type CreateTaskInput,
  type UpdateTaskInput,
} from "@/types/business.types";
export function createTask(
  store: AppStore,
  organizationId: string,
  projectId: string,
  input: CreateTaskInput,
  idempotencyKey: string
) {
  return businessRequest(
    store,
    `${projectPath(organizationId, projectId)}/tasks`,
    taskSchema,
    {
      method: "POST",
      body: createTaskSchema.parse(input),
      idempotencyKey,
    }
  );
}
export function updateTask(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  input: UpdateTaskInput,
  idempotencyKey: string
) {
  return businessRequest(
    store,
    taskPath(organizationId, projectId, taskId),
    taskSchema,
    {
      method: "PATCH",
      body: updateTaskSchema.parse(input),
      idempotencyKey,
    }
  );
}
