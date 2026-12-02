import { AppError } from "../../../errors/AppError";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import * as repository from "../repositories/invitation.repository";
import {
  createInvitationSchema,
  acceptInvitationSchema,
  invitationIdSchema,
} from "../validations/invitation.schema";
function assertOwner(tenant: TenantContext): void {
  if (tenant.role !== "ORGANIZATION_OWNER") {
    throw new AppError(
      "Only organization owners can manage invitations",
      403,
      "INSUFFICIENT_PERMISSIONS"
    );
  }
}
function handleDatabaseError(error: unknown): never {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error
  ) {
    if (error.code === "P2002") {
      throw new AppError(
        "Invitation or membership already exists",
        409,
        "DUPLICATE_INVITATION_OR_MEMBERSHIP"
      );
    }
    if (error.code === "P2034") {
      throw new AppError(
        "Concurrent operation detected. Please retry.",
        409,
        "CONCURRENT_OPERATION"
      );
    }
  }
  throw error;
}
export function listInvitations(tenant: TenantContext) {
  assertOwner(tenant);
  return repository.listInvitations(
    tenant.organizationId
  );
}
export async function createInvitation(
  tenant: TenantContext,
  input: unknown
) {
  assertOwner(tenant);
  const parsed = createInvitationSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      "Invalid invitation data",
      400,
      "INVALID_INVITATION_DATA"
    );
  }
  try {
    return await repository.createInvitation(
      tenant,
      parsed.data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function acceptInvitation(
  userId: string,
  input: unknown
) {
  const parsed = acceptInvitationSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      "Invalid invitation token",
      400,
      "INVALID_INVITATION_TOKEN"
    );
  }
  try {
    return await repository.acceptInvitation(
      userId,
      parsed.data.token
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function revokeInvitation(
  tenant: TenantContext,
  invitationId: unknown
) {
  assertOwner(tenant);
  const parsed = invitationIdSchema.safeParse(invitationId);
  if (!parsed.success) {
    throw new AppError(
      "Invalid invitation identifier",
      400,
      "INVALID_INVITATION_ID"
    );
  }
  try {
    await repository.revokeInvitation(
      tenant,
      parsed.data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
