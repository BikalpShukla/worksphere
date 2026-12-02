import {
  enqueueRealtimeEvent,
} from "../../realtime/services/realtime-outbox.service";
import { UnrecoverableError } from "bullmq";

import { prisma } from "../../../config/database";

import {
  analyticsJobSchema,
} from "../types/job.types";

import {
  requestAnalytics,
  ANALYTICS_ENDPOINTS,
} from "../clients/analytics.client";

const MAX_TASKS = 10000;
const MAX_ACTIVITIES = 20000;

export async function processAnalytics(
  input: unknown
) {
  const parsed = analyticsJobSchema.safeParse(
    input
  );

  if (!parsed.success) {
    throw new UnrecoverableError(
      "INVALID_ANALYTICS_JOB"
    );
  }

  const data = parsed.data;

  const snapshot = await prisma.$transaction(
    async (transaction) => {
      const project =
        await transaction.project.findFirst({
          where: {
            id: data.projectId,
            organizationId: data.organizationId,
          },

          select: {
            id: true,
          },
        });

      if (!project) {
        return null;
      }

      const tasks =
        await transaction.task.findMany({
          where: {
            organizationId: data.organizationId,
            projectId: data.projectId,
          },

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

      const activities =
        await transaction.activityEvent.findMany({
          where: {
            organizationId: data.organizationId,
            projectId: data.projectId,
          },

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

      return {
        tasks,
        activities,
      };
    },

    {
      isolationLevel: "RepeatableRead",
    }
  );

  if (!snapshot) {
    return {
      status: "SKIPPED",
      reason: "PROJECT_NOT_FOUND",
    };
  }

  if (
    snapshot.tasks.length > MAX_TASKS ||
    snapshot.activities.length > MAX_ACTIVITIES
  ) {
    throw new UnrecoverableError(
      "ANALYTICS_DATA_LIMIT_EXCEEDED"
    );
  }

  const payload = {
    organization_id: data.organizationId,
    project_id: data.projectId,

    as_of_date: new Date()
      .toISOString()
      .slice(0, 10),

    tasks: snapshot.tasks.map((task) => ({
      ...task,

      startDate:
        task.startDate
          ?.toISOString()
          .slice(0, 10) ?? null,

      dueDate:
        task.dueDate
          ?.toISOString()
          .slice(0, 10) ?? null,
    })),

    activities: snapshot.activities,
  };

  const results: Record<string, unknown> = {};

  for (const endpoint of ANALYTICS_ENDPOINTS) {
    results[endpoint] = await requestAnalytics(
      endpoint,
      payload
    );
  }

  await prisma.$transaction(async (tx) => {
    const eventKey = `analytics-completed-${data.outboxEventId}`;
    const existing = await tx.outboxEvent.findFirst({
      where: {
        organizationId: data.organizationId,
        eventKey: `realtime-${eventKey}`,
      },
      select: { id: true },
    });
    if (!existing) {
      await enqueueRealtimeEvent(tx, {
        organizationId: data.organizationId,
        projectId: data.projectId,
        entityId: data.projectId,
        eventKey,
        eventType: "analytics.updated",
      });
    }
  }, {
    isolationLevel: "Serializable",
  });
  return {
    status: "COMPLETED",
    organizationId: data.organizationId,
    projectId: data.projectId,
    outboxEventId: data.outboxEventId,
    generatedAt: new Date().toISOString(),
    results,
  };
}
