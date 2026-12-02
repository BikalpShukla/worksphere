import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";
const MAX_TASKS = 10000;
const MAX_ACTIVITIES = 20000;
export async function getAnalyticsSnapshot(
  organizationId: string,
  projectId: string
) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findFirst({
      where: {
        id: projectId,
        organizationId,
        organization: { isActive: true },
      },
      select: { id: true },
    });
    if (!project) {
      throw new AppError(
        "Project not found",
        404,
        "PROJECT_NOT_FOUND"
      );
    }
    const tasks = await tx.task.findMany({
      where: { organizationId, projectId },
      take: MAX_TASKS + 1,
      select: {
        id: true,
        organizationId: true,
        projectId: true,
        milestoneId: true,
        parentTaskId: true,
        assigneeMembershipId: true,
        createdByMembershipId: true,
        title: true,
        status: true,
        priority: true,
        startDate: true,
        dueDate: true,
        completedAt: true,
        version: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const activities = await tx.activityEvent.findMany({
      where: { organizationId, projectId },
      take: MAX_ACTIVITIES + 1,
      select: {
        id: true,
        organizationId: true,
        projectId: true,
        taskId: true,
        actorMembershipId: true,
        eventType: true,
        entityType: true,
        entityId: true,
        eventKey: true,
        createdAt: true,
      },
    });
    if (
      tasks.length > MAX_TASKS ||
      activities.length > MAX_ACTIVITIES
    ) {
      throw new AppError(
        "Analytics data limit exceeded",
        422,
        "ANALYTICS_DATA_LIMIT_EXCEEDED"
      );
    }
    return {
      organization_id: organizationId,
      project_id: projectId,
      as_of_date: new Date().toISOString().slice(0, 10),
      tasks: tasks.map(task => ({
        ...task,
        startDate:
          task.startDate?.toISOString().slice(0, 10) ?? null,
        dueDate:
          task.dueDate?.toISOString().slice(0, 10) ?? null,
      })),
      activities,
    };
  }, {
    isolationLevel: "RepeatableRead",
  });
}
