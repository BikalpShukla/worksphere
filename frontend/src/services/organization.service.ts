import { z } from "zod";
import type { AppStore } from "@/store";
import {
  ORGANIZATION_ROLES,
} from "@/types/auth.types";
import {
  businessRequest,
  organizationPath,
} from "@/lib/business-api";
import {
  organizationSchema,
  createOrganizationSchema,
  updateOrganizationSchema,
  type CreateOrganizationInput,
  type UpdateOrganizationInput,
} from "@/types/business.types";
const organizationDetailsSchema = organizationSchema.extend({
  description: z.string().nullable(),
});
const organizationMembershipSchema = z.object({
  id: z.uuid(),
  role: z.enum(ORGANIZATION_ROLES),
  organization: organizationDetailsSchema,
});
const createdOrganizationSchema = z.object({
  organization: organizationDetailsSchema,
  membership: z.object({
    id: z.uuid(),
    organizationId: z.uuid(),
    role: z.enum(ORGANIZATION_ROLES),
  }),
});
export function getOrganizations(
  store: AppStore,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    "/organizations",
    z.array(organizationMembershipSchema),
    { signal }
  );
}
export function getOrganization(
  store: AppStore,
  organizationId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    organizationPath(organizationId),
    organizationDetailsSchema,
    { signal }
  );
}
export function createOrganization(
  store: AppStore,
  input: CreateOrganizationInput
) {
  return businessRequest(
    store,
    "/organizations",
    createdOrganizationSchema,
    {
      method: "POST",
      body: createOrganizationSchema.parse(input),
    }
  );
}
export function updateOrganization(
  store: AppStore,
  organizationId: string,
  input: UpdateOrganizationInput
) {
  return businessRequest(
    store,
    organizationPath(organizationId),
    organizationDetailsSchema,
    {
      method: "PATCH",
      body: updateOrganizationSchema.parse(input),
    }
  );
}
