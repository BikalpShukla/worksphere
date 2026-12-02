import type { AppStore } from "@/store";
import {
  businessRequest,
  taskPath,
  queryString,
} from "@/lib/business-api";
import {
  commentSchema,
  createCommentSchema,
  paginatedSchema,
  paginationInputSchema,
  idempotencyKeySchema,
  type CreateCommentInput,
  type PaginationInput,
} from "@/types/business.types";
export function getComments(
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
    `${path}/comments${queryString(paginationInputSchema.parse(filters))}`,
    paginatedSchema(commentSchema),
    { signal }
  );
}
export function createComment(
  store: AppStore,
  organizationId: string,
  projectId: string,
  taskId: string,
  input: CreateCommentInput,
  idempotencyKey: string
) {
  return businessRequest(
    store,
    `${taskPath(organizationId, projectId, taskId)}/comments`,
    commentSchema,
    {
      method: "POST",
      body: createCommentSchema.parse(input),
      idempotencyKey: idempotencyKeySchema.parse(
        idempotencyKey
      ),
    }
  );
}
