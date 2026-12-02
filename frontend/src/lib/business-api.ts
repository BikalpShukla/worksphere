import { z } from "zod";
import type { AppStore } from "@/store";
import { authenticatedRequest } from "@/lib/authenticated-api-client";
import { responseSchema } from "@/types/business.types";
export function organizationPath(organizationId: string) {
  return `/organizations/${z.uuid().parse(organizationId)}`;
}
export function projectPath(
  organizationId: string,
  projectId: string
) {
  return `${organizationPath(organizationId)}/projects/${z.uuid().parse(projectId)}`;
}
export function taskPath(
  organizationId: string,
  projectId: string,
  taskId: string
) {
  return `${projectPath(organizationId, projectId)}/tasks/${z.uuid().parse(taskId)}`;
}
export function queryString(
  filters: Record<string, string | number | boolean | undefined>
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
export async function businessRequest<T>(
  store: AppStore,
  path: string,
  schema: z.ZodType<T>,
  options: Parameters<typeof authenticatedRequest>[3] = {}
): Promise<T> {
  const response = await authenticatedRequest(
    store,
    path,
    responseSchema(schema),
    options
  );
  return response.data;
}
