import {
  encryptInvitationToken,
} from "../utils/invitation-encryption.util";
import {
  isEmailEnabled,
} from "../../email/config/email.config";
import {
  createOutboxEvent,
} from "../../outbox/services/outbox.service";
import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import type {
  CreateInvitationInput,
} from "../validations/invitation.schema";
import {
  generateInvitationToken,
  hashInvitationToken,
} from "../utils/invitation-token.util";
const invitationSelect = {
  id: true,
  organizationId: true,
  invitedByMembershipId: true,
  email: true,
  role: true,
  status: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;
export function listInvitations(organizationId: string) {
  return prisma.invitation.findMany({
    where: { organizationId },
    select: invitationSelect,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}
export function createInvitation(
  tenant: TenantContext,
  input: CreateInvitationInput
) {
  const generated = generateInvitationToken();
  return prisma.$transaction(async (tx) => {
    const actor = await tx.membership.findFirst({
      where: {
        id: tenant.membershipId,
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        role: "ORGANIZATION_OWNER",
        isActive: true,
        user: { isActive: true },
        organization: { isActive: true },
      },
    });
    if (!actor) {
      throw new AppError(
        "Invitation access denied",
        403,
        "INVITATION_ACCESS_DENIED"
      );
    }
    const existingMember = await tx.membership.findFirst({
      where: {
        organizationId: tenant.organizationId,
        user: { email: input.email },
      },
    });
    if (existingMember) {
      throw new AppError(
        "User already has a membership",
        409,
        "MEMBERSHIP_ALREADY_EXISTS"
      );
    }
    await tx.invitation.updateMany({
      where: {
        organizationId: tenant.organizationId,
        email: input.email,
        status: "PENDING",
        expiresAt: { lte: new Date() },
      },
      data: { status: "EXPIRED" },
    });
    const invitation = await tx.invitation.create({
      data: {
        organizationId: tenant.organizationId,
        invitedByMembershipId: tenant.membershipId,
        email: input.email,
        role: input.role,
        tokenHash: generated.tokenHash,
        expiresAt: generated.expiresAt,
      },
      select: invitationSelect,
    });
    if (isEmailEnabled()) {
      const encryptedToken = encryptInvitationToken(
        generated.token,
        tenant.organizationId,
        invitation.id
      );
      await createOutboxEvent(tx, {
        organizationId: tenant.organizationId,
        eventKey: `invitation-email-${invitation.id}`,
        aggregateType: "invitation",
        aggregateId: invitation.id,
        payload: {
          eventType: "invitation.email.requested",
          invitationId: invitation.id,
          encryptedToken,
        },
      });
    }
    await tx.auditEvent.create({
      data: {
        organizationId: tenant.organizationId,
        actorUserId: tenant.userId,
        actorMembershipId: tenant.membershipId,
        action: "invitation.created",
        resourceType: "invitation",
        resourceId: invitation.id,
        outcome: "SUCCESS",
      },
    });
    return {
      invitation,
      token: generated.token,
    };
  }, {
    isolationLevel: "Serializable",
  });
}
export function acceptInvitation(
  userId: string,
  token: string
) {
  const tokenHash = hashInvitationToken(token);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({
      where: {
        id: userId,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
      },
    });
    if (!user || !user.emailVerifiedAt) {
      throw new AppError(
        "Verified email is required",
        403,
        "VERIFIED_EMAIL_REQUIRED"
      );
    }
    const invitation = await tx.invitation.findFirst({
      where: {
        tokenHash,
        email: user.email.toLowerCase(),
        status: "PENDING",
        expiresAt: { gt: new Date() },
        organization: { isActive: true },
        invitedBy: {
          isActive: true,
          role: "ORGANIZATION_OWNER",
          user: { isActive: true },
        },
      },
    });
    if (!invitation) {
      throw new AppError(
        "Invalid or expired invitation",
        400,
        "INVALID_INVITATION"
      );
    }
    const existingMember = await tx.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: invitation.organizationId,
          userId,
        },
      },
    });
    if (existingMember) {
      throw new AppError(
        "Membership already exists",
        409,
        "MEMBERSHIP_ALREADY_EXISTS"
      );
    }
    const now = new Date();
    const claimed = await tx.invitation.updateMany({
      where: {
        id: invitation.id,
        status: "PENDING",
        expiresAt: { gt: now },
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: now,
      },
    });
    if (claimed.count !== 1) {
      throw new AppError(
        "Invitation is no longer available",
        409,
        "INVITATION_ALREADY_PROCESSED"
      );
    }
    const membership = await tx.membership.create({
      data: {
        organizationId: invitation.organizationId,
        userId,
        role: invitation.role,
      },
    });
    await tx.auditEvent.create({
      data: {
        organizationId: invitation.organizationId,
        actorUserId: userId,
        actorMembershipId: membership.id,
        action: "invitation.accepted",
        resourceType: "invitation",
        resourceId: invitation.id,
        outcome: "SUCCESS",
      },
    });
    return membership;
  }, {
    isolationLevel: "Serializable",
  });
}
export function revokeInvitation(
  tenant: TenantContext,
  invitationId: string
) {
  return prisma.$transaction(async (tx) => {
    const actor = await tx.membership.findFirst({
      where: {
        id: tenant.membershipId,
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        role: "ORGANIZATION_OWNER",
        isActive: true,
        user: { isActive: true },
        organization: { isActive: true },
      },
    });
    if (!actor) {
      throw new AppError(
        "Invitation access denied",
        403,
        "INVITATION_ACCESS_DENIED"
      );
    }
    const result = await tx.invitation.updateMany({
      where: {
        id: invitationId,
        organizationId: tenant.organizationId,
        status: "PENDING",
      },
      data: { status: "REVOKED" },
    });
    if (result.count !== 1) {
      throw new AppError(
        "Pending invitation not found",
        404,
        "INVITATION_NOT_FOUND"
      );
    }
    await tx.auditEvent.create({
      data: {
        organizationId: tenant.organizationId,
        actorUserId: tenant.userId,
        actorMembershipId: tenant.membershipId,
        action: "invitation.revoked",
        resourceType: "invitation",
        resourceId: invitationId,
        outcome: "SUCCESS",
      },
    });
  }, {
    isolationLevel: "Serializable",
  });
}
