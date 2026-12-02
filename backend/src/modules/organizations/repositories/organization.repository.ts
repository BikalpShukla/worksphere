import { prisma } from "../../../config/database";
import type {
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from "../validations/organization.schema";
export function findUserOrganizations(userId: string) {
  return prisma.membership.findMany({
    where: {
      userId,
      isActive: true,
      organization: { isActive: true },
    },
    select: {
      id: true,
      role: true,
      organization: true,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}
export function findOrganization(id: string) {
  return prisma.organization.findFirst({
    where: { id, isActive: true },
  });
}
export function createOrganization(
  userId: string,
  input: CreateOrganizationInput
) {
  return prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
      },
    });
    const membership = await tx.membership.create({
      data: {
        organizationId: organization.id,
        userId,
        role: "ORGANIZATION_OWNER",
      },
    });
    await tx.auditEvent.create({
      data: {
        organizationId: organization.id,
        actorUserId: userId,
        actorMembershipId: membership.id,
        action: "organization.created",
        resourceType: "organization",
        resourceId: organization.id,
        outcome: "SUCCESS",
      },
    });
    return { organization, membership };
  });
}
export function updateOrganization(
  id: string,
  input: UpdateOrganizationInput
) {
  return prisma.organization.update({
    where: { id, isActive: true },
    data: {
      ...(input.name !== undefined
        ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description } : {}),
    },
  });
}
