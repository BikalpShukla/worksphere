import { z } from "zod";

import type { AppStore } from "@/store";

import {
  ORGANIZATION_ROLES,
  type UserMembership,
} from "@/types/auth.types";

import {
  authenticatedRequest,
} from "@/lib/authenticated-api-client";

const membershipSchema = z.object({
  membershipId: z.uuid(),
  organizationId: z.uuid(),
  organizationName: z.string().min(1),
  organizationSlug: z.string().min(1),
  role: z.enum(ORGANIZATION_ROLES),
});

const membershipResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),

  data: z.object({
    memberships: z.array(membershipSchema),
  }),
});

export async function getMemberships(
  store: AppStore
): Promise<UserMembership[]> {
  const response = await authenticatedRequest(
    store,
    "/auth/memberships",
    membershipResponseSchema
  );

  return response.data.memberships;
}