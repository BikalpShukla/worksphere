import { prisma } from "../../../config/database";
import type {
  Prisma,
} from "../../../generated/prisma/client";

type ResourceRepositoryClient = Pick<
  Prisma.TransactionClient,
  "project" | "task"
>;

export async function findProjectAccessRecord(
  organizationId: string,
  projectId: string,
  membershipId: string,
  client: ResourceRepositoryClient = prisma
) {
  return client.project.findFirst({
    where: {
      id: projectId,
      organizationId,
    },

    select: {
      id: true,
      organizationId: true,
      managerMembershipId: true,

      projectMembers: {
        where: {
          membershipId,
        },

        select: {
          membershipId: true,
        },

        take: 1,
      },
    },
  });
}

export async function findTaskAccessRecord(
  organizationId: string,
  taskId: string,
  client: ResourceRepositoryClient = prisma
) {
  return client.task.findFirst({
    where: {
      id: taskId,
      organizationId,
    },

    select: {
      id: true,
      organizationId: true,
      projectId: true,
      assigneeMembershipId: true,
      createdByMembershipId: true,
    },
  });
}