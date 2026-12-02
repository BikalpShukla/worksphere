import { z } from "zod";
import type { AppStore } from "@/store";
import {
  authenticatedRequest,
} from "@/lib/authenticated-api-client";
import {
  businessRequest,
  organizationPath,
} from "@/lib/business-api";
import {
  invitationSchema,
} from "@/types/business.types";
function invitationsPath(organizationId: string) {
  return `${organizationPath(organizationId)}/invitations`;
}
export function getInvitations(
  store: AppStore,
  organizationId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    invitationsPath(organizationId),
    z.array(invitationSchema),
    { signal }
  );
}
export function revokeInvitation(
  store: AppStore,
  organizationId: string,
  invitationId: string
) {
  return authenticatedRequest(
    store,
    `${invitationsPath(organizationId)}/${z.uuid().parse(invitationId)}`,
    z.undefined(),
    { method: "DELETE" }
  );
}
import {
  createInvitationSchema,
  acceptInvitationSchema,
  invitationRoleSchema,
  type CreateInvitationInput,
} from "@/types/business.types";
const createdInvitationSchema = z.object({
  invitation: invitationSchema,
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
const acceptedMembershipSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  userId: z.uuid(),
  role: invitationRoleSchema,
  isActive: z.boolean(),
});
export function createInvitation(
  store: AppStore,
  organizationId: string,
  input: CreateInvitationInput
) {
  return businessRequest(
    store,
    invitationsPath(organizationId),
    createdInvitationSchema,
    {
      method: "POST",
      body: createInvitationSchema.parse(input),
    }
  );
}
export function acceptInvitation(
  store: AppStore,
  token: string
) {
  return businessRequest(
    store,
    "/invitations/accept",
    acceptedMembershipSchema,
    {
      method: "POST",
      body: acceptInvitationSchema.parse({ token }),
    }
  );
}
