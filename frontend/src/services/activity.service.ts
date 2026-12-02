import type { AppStore } from "@/store";
import {
  businessRequest,
  projectPath,
  taskPath,
  queryString,
} from "@/lib/business-api";
import {
  activitySchema,
  paginatedSchema,
  paginationInputSchema,
  type PaginationInput,
} from "@/types/business.types";
export function getProjectActivity(
  store: AppStore,
  organizationId: string,
  projectId: string,
  filters: PaginationInput = {},
  signal?: AbortSignal
) {
  const path = projectPath(
    organizationId,
    projectId
  );
  return businessRequest(
    store,
    `${path}/activity${queryString(paginationInputSchema.parse(filters))}`,
    paginatedSchema(activitySchema),
    { signal }
  );
}
export function getTaskActivity(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  filters: PaginationInput = {},
  signal?: AbortSignal
) {
  const path = taskPath(
    organizationId,
    projectId,
    taskId
  );
  return businessRequest(
    store,
    `${path}/activity${queryString(paginationInputSchema.parse(filters))}`,
    paginatedSchema(activitySchema),
    { signal }
  );
}
