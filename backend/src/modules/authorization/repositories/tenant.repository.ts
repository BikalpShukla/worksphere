import { prisma } from "../../../config/database";
import type {
  Prisma,
} from "../../../generated/prisma/client";
import type {
  UserMembership,
} from "../types/membership.types";
import type {
  TenantContext,
} from "../types/tenant-context.types";

type TenantRepositoryClient = Pick<
  Prisma.TransactionClient,
  "membership"
>;

export async function findActiveTenantMembership(
  userId: string,
  organizationId: string,
  client: TenantRepositoryClient = prisma
): Promise<TenantContext | null> {

  const membership = await client.membership.findFirst({
    where: {
      userId,
      organizationId,
      isActive: true,

      user: {
        isActive: true,
      },

      organization: {
        isActive: true,
      },
    },

    select: {
      id: true,
      userId: true,
      organizationId: true,
      role: true,
    },
  });

  if (!membership) {
    return null;
  }

  return {
    membershipId: membership.id,
    userId: membership.userId,
    organizationId: membership.organizationId,
    role: membership.role,
  };
}
export async function findActiveUserMemberships(
  userId: string,
  client: TenantRepositoryClient = prisma
): Promise<UserMembership[]> {
  const memberships = await client.membership.findMany({
    where: {
      userId,
      isActive: true,

      user: {
        isActive: true,
      },

      organization: {
        isActive: true,
      },
    },

    select: {
      id: true,
      organizationId: true,
      role: true,

      organization: {
        select: {
          name: true,
          slug: true,
        },
      },
    },

    orderBy: [
      {
        organization: {
          name: "asc",
        },
      },
      {
        id: "asc",
      },
    ],
  });

  return memberships.map((membership) => ({
    membershipId: membership.id,
    organizationId: membership.organizationId,
    organizationName: membership.organization.name,
    organizationSlug: membership.organization.slug,
    role: membership.role,
  }));
}