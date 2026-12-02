import { z } from "zod";
import type { AppStore } from "@/store";
import {
  businessRequest,
  projectPath,
} from "@/lib/business-api";
import {
  milestoneSchema,
  createMilestoneSchema,
  updateMilestoneSchema,
  type CreateMilestoneInput,
  type UpdateMilestoneInput,
} from "@/types/business.types";
function milestonesPath(
  organizationId: string,
  projectId: string
) {
  return `${projectPath(organizationId, projectId)}/milestones`;
}
function milestonePath(
  organizationId: string,
  projectId: string,
  milestoneId: string
) {
  return `${milestonesPath(organizationId, projectId)}/${z.uuid().parse(milestoneId)}`;
}
export function getMilestones(
  store: AppStore,
  organizationId: string,
  projectId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    milestonesPath(organizationId, projectId),
    z.array(milestoneSchema),
    { signal }
  );
}
export function getMilestone(
  store: AppStore,
  organizationId: string,
  projectId: string,
  milestoneId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    milestonePath(organizationId, projectId, milestoneId),
    milestoneSchema,
    { signal }
  );
}
export function createMilestone(
  store: AppStore,
  organizationId: string,
  projectId: string,
  input: CreateMilestoneInput
) {
  return businessRequest(
    store,
    milestonesPath(organizationId, projectId),
    milestoneSchema,
    {
      method: "POST",
      body: createMilestoneSchema.parse(input),
    }
  );
}
export function updateMilestone(
  store: AppStore,
  organizationId: string,
  projectId: string,
  milestoneId: string,
  input: UpdateMilestoneInput
) {
  return businessRequest(
    store,
    milestonePath(organizationId, projectId, milestoneId),
    milestoneSchema,
    {
      method: "PATCH",
      body: updateMilestoneSchema.parse(input),
    }
  );
}
