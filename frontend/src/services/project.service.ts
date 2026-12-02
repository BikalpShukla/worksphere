import type { AppStore } from "@/store";
import {
  businessRequest,
  organizationPath,
  projectPath,
  queryString,
} from "@/lib/business-api";
import {
  projectSchema,
  paginatedSchema,
  createProjectSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
  type ProjectStatus,
} from "@/types/business.types";
export interface ProjectFilters {
  page?: number;
  limit?: number;
  status?: ProjectStatus;
}
export function getProjects(
  store: AppStore,
  organizationId: string,
  filters: ProjectFilters = {},
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    `${organizationPath(organizationId)}/projects${queryString({...filters})}`,
    paginatedSchema(projectSchema),
    { signal }
  );
}
export function getProject(
  store: AppStore,
  organizationId: string,
  projectId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    projectPath(organizationId, projectId),
    projectSchema,
    { signal }
  );
}
export function createProject(
  store: AppStore,
  organizationId: string,
  input: CreateProjectInput
) {
  return businessRequest(
    store,
    `${organizationPath(organizationId)}/projects`,
    projectSchema,
    {
      method: "POST",
      body: createProjectSchema.parse(input),
    }
  );
}
export function updateProject(
  store: AppStore,
  organizationId: string,
  projectId: string,
  input: UpdateProjectInput
) {
  return businessRequest(
    store,
    projectPath(organizationId, projectId),
    projectSchema,
    {
      method: "PATCH",
      body: updateProjectSchema.parse(input),
    }
  );
}
