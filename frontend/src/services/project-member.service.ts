import { z } from "zod";
import type { AppStore } from "@/store";
import {
  businessRequest,
  projectPath,
} from "@/lib/business-api";
import {
  authenticatedRequest,
} from "@/lib/authenticated-api-client";
import {
  projectMemberSchema,
} from "@/types/business.types";
import {
  ORGANIZATION_ROLES,
} from "@/types/auth.types";
const projectMemberDetailsSchema = projectMemberSchema.extend({
  membership: z.object({
    role: z.enum(ORGANIZATION_ROLES),
    user: z.object({
      id: z.uuid(),
      name: z.string(),
    }),
  }).optional(),
});
function membersPath(
  organizationId: string,
  projectId: string
) {
  return `${projectPath(organizationId, projectId)}/members`;
}
export function getProjectMembers(
  store: AppStore,
  organizationId: string,
  projectId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    membersPath(organizationId, projectId),
    z.array(projectMemberDetailsSchema),
    { signal }
  );
}
export function addProjectMember(
  store: AppStore,
  organizationId: string,
  projectId: string,
  membershipId: string
) {
  return businessRequest(
    store,
    membersPath(organizationId, projectId),
    projectMemberSchema,
    {
      method: "POST",
      body: {
        membershipId: z.uuid().parse(membershipId),
      },
    }
  );
}
export function removeProjectMember(
  store: AppStore,
  organizationId: string,
  projectId: string,
  membershipId: string
) {
  return authenticatedRequest(
    store,
    `${membersPath(organizationId, projectId)}/${z.uuid().parse(membershipId)}`,
    z.undefined(),
    { method: "DELETE" }
  );
}
