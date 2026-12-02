import { z } from "zod";
import type { AppStore } from "@/store";
import {
  businessRequest,
  projectPath,
  queryString,
} from "@/lib/business-api";
import {
  workflowSchema,
  createWorkflowSchema,
  updateWorkflowSchema,
  paginatedSchema,
  paginationInputSchema,
  idempotencyKeySchema,
  type PaginationInput,
  type CreateWorkflowInput,
  type UpdateWorkflowInput,
} from "@/types/business.types";
function workflowsPath(
  organizationId: string,
  projectId: string
) {
  return `${projectPath(organizationId, projectId)}/workflows`;
}
function workflowPath(
  organizationId: string,
  projectId: string,
  workflowId: string
) {
  return `${workflowsPath(organizationId, projectId)}/${z.uuid().parse(workflowId)}`;
}
export function getWorkflows(
  store: AppStore,
  organizationId: string,
  projectId: string,
  filters: PaginationInput = {},
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    `${workflowsPath(organizationId, projectId)}${queryString(paginationInputSchema.parse(filters))}`,
    paginatedSchema(workflowSchema),
    { signal }
  );
}
export function getWorkflow(
  store: AppStore,
  organizationId: string,
  projectId: string,
  workflowId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    workflowPath(
      organizationId,
      projectId,
      workflowId
    ),
    workflowSchema,
    { signal }
  );
}
export function createWorkflow(
  store: AppStore,
  organizationId: string,
  projectId: string,
  input: CreateWorkflowInput,
  idempotencyKey: string
) {
  return businessRequest(
    store,
    workflowsPath(organizationId, projectId),
    workflowSchema,
    {
      method: "POST",
      body: createWorkflowSchema.parse(input),
      idempotencyKey: idempotencyKeySchema.parse(
        idempotencyKey
      ),
    }
  );
}
export function updateWorkflow(
  store: AppStore,
  organizationId: string,
  projectId: string,
  workflowId: string,
  input: UpdateWorkflowInput,
  idempotencyKey: string
) {
  return businessRequest(
    store,
    workflowPath(
      organizationId,
      projectId,
      workflowId
    ),
    workflowSchema,
    {
      method: "PATCH",
      body: updateWorkflowSchema.parse(input),
      idempotencyKey: idempotencyKeySchema.parse(
        idempotencyKey
      ),
    }
  );
}
