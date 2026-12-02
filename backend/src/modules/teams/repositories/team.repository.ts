import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
import type {
  CreateTeamInput,
  UpdateTeamInput,
} from "../validations/team.schema";
export function listTeams(organizationId: string) {
  return prisma.team.findMany({
    where: { organizationId, isActive: true },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      _count: {
        select: { members: true, projects: true },
      },
    },
  });
}
export function findTeam(
  organizationId: string,
  teamId: string
) {
  return prisma.team.findFirst({
    where: {
      id: teamId,
      organizationId,
      isActive: true,
    },
    include: {
      members: {
        take: 100,
        orderBy: { createdAt: "asc" },
        where: {
          membership: {
            isActive: true,
            user: { isActive: true },
          },
        },
        select: {
          id: true,
          membershipId: true,
          createdAt: true,
          membership: {
            select: {
              role: true,
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });
}
export function createTeam(
  organizationId: string,
  input: CreateTeamInput
) {
  return prisma.team.create({
    data: {
      organizationId,
      name: input.name,
      description: input.description ?? null,
    },
  });
}
export function updateTeam(
  organizationId: string,
  teamId: string,
  input: UpdateTeamInput
) {
  return prisma.team.update({
    where: {
      id: teamId,
      organizationId,
    },
    data: {
      ...(input.name !== undefined
        ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description } : {}),
      ...(input.isActive !== undefined
        ? { isActive: input.isActive } : {}),
    },
  });
}
export function addTeamMember(
  organizationId: string,
  teamId: string,
  membershipId: string
) {
  return prisma.$transaction(async (tx) => {
    const team = await tx.team.findFirst({
      where: {
        id: teamId,
        organizationId,
        isActive: true,
      },
    });
    if (!team) {
      throw new AppError(
        "Team not found", 404, "TEAM_NOT_FOUND"
      );
    }
    const membership = await tx.membership.findFirst({
      where: {
        id: membershipId,
        organizationId,
        isActive: true,
        user: { isActive: true },
      },
    });
    if (!membership) {
      throw new AppError(
        "Membership not found",
        404,
        "MEMBERSHIP_NOT_FOUND"
      );
    }
    await tx.teamMember.createMany({
      data: {
        organizationId,
        teamId,
        membershipId,
      },
      skipDuplicates: true,
    });
    return tx.teamMember.findUniqueOrThrow({
      where: {
        organizationId_teamId_membershipId: {
          organizationId,
          teamId,
          membershipId,
        },
      },
    });
  });
}
export function removeTeamMember(
  organizationId: string,
  teamId: string,
  membershipId: string
) {
  return prisma.teamMember.deleteMany({
    where: {
      organizationId,
      teamId,
      membershipId,
    },
  });
}
