
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import {
  prisma,
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  type TenantFixture,
} from "./helpers/fixtures.helper";

const transactionOptions = {
  maxWait: 10000,
  timeout: 15000,
};

type UpdateStatus = "IN_PROGRESS" | "BLOCKED";

class TaskVersionConflictError extends Error {
  constructor() {
    super("Task version conflict");
    this.name = "TaskVersionConflictError";
  }
}

// ----------------------------------------
// Create committed test fixture
// ----------------------------------------

async function createCommittedFixture(): Promise<TenantFixture> {
  return prisma.$transaction(
    async (tx) => createTenantFixture(tx),
    transactionOptions
  );
}

// ----------------------------------------
// Cleanup committed test fixture
// ----------------------------------------

async function cleanupFixture(
  fixture: TenantFixture
): Promise<void> {
  const organizationId = fixture.organization.id;

  await prisma.$transaction(async (tx) => {
    await tx.notification.deleteMany({
      where: { organizationId },
    });

    await tx.outboxEvent.deleteMany({
      where: { organizationId },
    });

    await tx.activityEvent.deleteMany({
      where: { organizationId },
    });

    await tx.task.deleteMany({
      where: { organizationId },
    });

    await tx.milestone.deleteMany({
      where: { organizationId },
    });

    await tx.projectMember.deleteMany({
      where: { organizationId },
    });

    await tx.project.deleteMany({
      where: { organizationId },
    });

    await tx.teamMember.deleteMany({
      where: { organizationId },
    });

    await tx.team.deleteMany({
      where: { organizationId },
    });

    await tx.membership.deleteMany({
      where: { organizationId },
    });

    await tx.organization.delete({
      where: { id: organizationId },
    });

    await tx.user.delete({
      where: { id: fixture.user.id },
    });
  }, transactionOptions);
}

// ----------------------------------------
// Optimistic locking test operation
// ----------------------------------------

async function updateTaskWithVersion(
  fixture: TenantFixture,
  expectedVersion: number,
  newStatus: UpdateStatus,
  eventKey: string
) {
  return prisma.$transaction(async (tx) => {
    const currentTask = await tx.task.findFirst({
      where: {
        id: fixture.task.id,
        organizationId: fixture.organization.id,
        version: expectedVersion,
      },
    });

    if (!currentTask) {
      throw new TaskVersionConflictError();
    }

    // Atomic compare-and-update operation.
    const result = await tx.task.updateMany({
      where: {
        id: fixture.task.id,
        organizationId: fixture.organization.id,
        version: expectedVersion,
      },
      data: {
        status: newStatus,
        version: {
          increment: 1,
        },
      },
    });

    if (result.count !== 1) {
      throw new TaskVersionConflictError();
    }

    const activity = await tx.activityEvent.create({
      data: {
        organizationId: fixture.organization.id,
        projectId: fixture.project.id,
        taskId: fixture.task.id,
        actorMembershipId: fixture.membership.id,
        eventType: "TASK_STATUS_CHANGED",
        entityType: "TASK",
        entityId: fixture.task.id,
        eventKey,
        previousData: {
          status: currentTask.status,
          version: expectedVersion,
        },
        newData: {
          status: newStatus,
          version: expectedVersion + 1,
        },
      },
    });

    await tx.outboxEvent.create({
      data: {
        organizationId: fixture.organization.id,
        eventKey,
        eventType: "TASK_STATUS_CHANGED",
        aggregateType: "TASK",
        aggregateId: fixture.task.id,
        payload: {
          taskId: fixture.task.id,
          organizationId: fixture.organization.id,
          status: newStatus,
          version: expectedVersion + 1,
        },
      },
    });

    await tx.notification.create({
      data: {
        organizationId: fixture.organization.id,
        recipientMembershipId: fixture.membership.id,
        activityEventId: activity.id,
        type: "TASK_STATUS_CHANGED",
        channel: "IN_APP",
        title: "Task Status Updated",
        message: `Task status changed to ${newStatus}`,
        deduplicationKey: eventKey,
      },
    });

    return tx.task.findUniqueOrThrow({
      where: {
        id: fixture.task.id,
      },
    });
  }, transactionOptions);
}

// ----------------------------------------
// Concurrent task update tests
// ----------------------------------------

describe("PostgreSQL Concurrent Task Update Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. Successful version-based update
  // ----------------------------------------

  it("should update a task when the expected version matches", async () => {
    const fixture = await createCommittedFixture();

    try {
      const updatedTask = await updateTaskWithVersion(
        fixture,
        fixture.task.version,
        "IN_PROGRESS",
        randomUUID()
      );

      expect(updatedTask.status).toBe("IN_PROGRESS");

      expect(updatedTask.version).toBe(
        fixture.task.version + 1
      );

      const persistedTask =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(persistedTask.status).toBe("IN_PROGRESS");

      expect(persistedTask.version).toBe(
        fixture.task.version + 1
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 2. Reject stale task version
  // ----------------------------------------

  it("should reject an update using a stale task version", async () => {
    const fixture = await createCommittedFixture();

    try {
      await updateTaskWithVersion(
        fixture,
        fixture.task.version,
        "IN_PROGRESS",
        randomUUID()
      );

      await expect(
        updateTaskWithVersion(
          fixture,
          fixture.task.version,
          "BLOCKED",
          randomUUID()
        )
      ).rejects.toBeInstanceOf(
        TaskVersionConflictError
      );

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.status).toBe("IN_PROGRESS");

      expect(task.version).toBe(
        fixture.task.version + 1
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 3. Concurrent updates
  // ----------------------------------------

  it("should allow only one concurrent update using the same task version", async () => {
    const fixture = await createCommittedFixture();

    try {
      const expectedVersion = fixture.task.version;

      const results = await Promise.allSettled([
        updateTaskWithVersion(
          fixture,
          expectedVersion,
          "IN_PROGRESS",
          randomUUID()
        ),

        updateTaskWithVersion(
          fixture,
          expectedVersion,
          "BLOCKED",
          randomUUID()
        ),
      ]);

      const successful = results.filter(
        (result) => result.status === "fulfilled"
      );

      const failed = results.filter(
        (result) => result.status === "rejected"
      );

      expect(successful).toHaveLength(1);
      expect(failed).toHaveLength(1);

      expect(failed[0]?.reason).toBeInstanceOf(
        TaskVersionConflictError
      );

      const winner = successful[0]?.value;

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.version).toBe(expectedVersion + 1);

      expect(task.status).toBe(winner?.status);
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 4. Multiple competing updates
  // ----------------------------------------

  it("should prevent lost updates when multiple requests compete for the same version", async () => {
    const fixture = await createCommittedFixture();

    try {
      const expectedVersion = fixture.task.version;

      const results = await Promise.allSettled(
        Array.from({ length: 5 }, (_, index) =>
          updateTaskWithVersion(
            fixture,
            expectedVersion,
            index % 2 === 0
              ? "IN_PROGRESS"
              : "BLOCKED",
            randomUUID()
          )
        )
      );

      const successful = results.filter(
        (result) => result.status === "fulfilled"
      );

      const failed = results.filter(
        (result) => result.status === "rejected"
      );

      expect(successful).toHaveLength(1);
      expect(failed).toHaveLength(4);

      for (const result of failed) {
        expect(result.reason).toBeInstanceOf(
          TaskVersionConflictError
        );
      }

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.version).toBe(expectedVersion + 1);

      expect(task.status).toBe(
        successful[0]?.value.status
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 5. Preserve activity history
  // ----------------------------------------

  it("should preserve activity history only for the successful concurrent update", async () => {
    const fixture = await createCommittedFixture();

    const eventKeyA = randomUUID();
    const eventKeyB = randomUUID();

    try {
      const results = await Promise.allSettled([
        updateTaskWithVersion(
          fixture,
          fixture.task.version,
          "IN_PROGRESS",
          eventKeyA
        ),

        updateTaskWithVersion(
          fixture,
          fixture.task.version,
          "BLOCKED",
          eventKeyB
        ),
      ]);

      expect(
        results.filter(
          (result) => result.status === "fulfilled"
        )
      ).toHaveLength(1);

      const winnerIndex = results.findIndex(
        (result) => result.status === "fulfilled"
      );

      const winningEventKey =
        winnerIndex === 0 ? eventKeyA : eventKeyB;

      const activities =
        await prisma.activityEvent.findMany({
          where: {
            organizationId: fixture.organization.id,
            taskId: fixture.task.id,
          },
        });

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(activities).toHaveLength(1);

      expect(activities[0]?.eventKey).toBe(
        winningEventKey
      );

      expect(activities[0]?.previousData).toEqual({
        status: fixture.task.status,
        version: fixture.task.version,
      });

      expect(activities[0]?.newData).toEqual({
        status: task.status,
        version: task.version,
      });
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 6. Prevent duplicate side effects
  // ----------------------------------------

  it("should create only one outbox event and notification for competing updates", async () => {
    const fixture = await createCommittedFixture();

    const eventKey = randomUUID();

    try {
      const results = await Promise.allSettled([
        updateTaskWithVersion(
          fixture,
          fixture.task.version,
          "IN_PROGRESS",
          eventKey
        ),

        updateTaskWithVersion(
          fixture,
          fixture.task.version,
          "IN_PROGRESS",
          eventKey
        ),
      ]);

      const successful = results.filter(
        (result) => result.status === "fulfilled"
      );

      const failed = results.filter(
        (result) => result.status === "rejected"
      );

      expect(successful).toHaveLength(1);
      expect(failed).toHaveLength(1);

      expect(failed[0]?.reason).toBeInstanceOf(
        TaskVersionConflictError
      );

      const activities =
        await prisma.activityEvent.findMany({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      const outboxEvents =
        await prisma.outboxEvent.findMany({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      const notifications =
        await prisma.notification.findMany({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      expect(activities).toHaveLength(1);
      expect(outboxEvents).toHaveLength(1);
      expect(notifications).toHaveLength(1);

      expect(outboxEvents[0]?.eventKey).toBe(
        eventKey
      );

      expect(notifications[0]?.deduplicationKey).toBe(
        eventKey
      );

      expect(notifications[0]?.activityEventId).toBe(
        activities[0]?.id
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 7. Retry using refreshed task version
  // ----------------------------------------

  it("should allow a new update after refreshing the stale task version", async () => {
    const fixture = await createCommittedFixture();

    try {
      await updateTaskWithVersion(
        fixture,
        fixture.task.version,
        "IN_PROGRESS",
        randomUUID()
      );

      await expect(
        updateTaskWithVersion(
          fixture,
          fixture.task.version,
          "BLOCKED",
          randomUUID()
        )
      ).rejects.toBeInstanceOf(
        TaskVersionConflictError
      );

      const refreshedTask =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      const updatedTask = await updateTaskWithVersion(
        fixture,
        refreshedTask.version,
        "BLOCKED",
        randomUUID()
      );

      expect(updatedTask.status).toBe("BLOCKED");

      expect(updatedTask.version).toBe(
        fixture.task.version + 2
      );

      const activityCount =
        await prisma.activityEvent.count({
          where: {
            organizationId: fixture.organization.id,
            taskId: fixture.task.id,
          },
        });

      const outboxCount =
        await prisma.outboxEvent.count({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      const notificationCount =
        await prisma.notification.count({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      expect(activityCount).toBe(2);
      expect(outboxCount).toBe(2);
      expect(notificationCount).toBe(2);
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 8. Rollback when side effect fails
  // ----------------------------------------

  it("should rollback a version increment when duplicate activity creation fails", async () => {
    const fixture = await createCommittedFixture();

    const eventKey = randomUUID();

    try {
      const firstUpdate = await updateTaskWithVersion(
        fixture,
        fixture.task.version,
        "IN_PROGRESS",
        eventKey
      );

      await expect(
        updateTaskWithVersion(
          fixture,
          firstUpdate.version,
          "BLOCKED",
          eventKey
        )
      ).rejects.toMatchObject({
        code: "P2002",
      });

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.status).toBe("IN_PROGRESS");

      expect(task.version).toBe(firstUpdate.version);

      const activityCount =
        await prisma.activityEvent.count({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      const outboxCount =
        await prisma.outboxEvent.count({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      const notificationCount =
        await prisma.notification.count({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      expect(activityCount).toBe(1);
      expect(outboxCount).toBe(1);
      expect(notificationCount).toBe(1);
    } finally {
      await cleanupFixture(fixture);
    }
  });
});
