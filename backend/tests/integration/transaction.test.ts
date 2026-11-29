
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import type { Prisma } from "../../src/generated/prisma/client";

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

// ----------------------------------------
// Create committed test fixtures
// ----------------------------------------

async function createCommittedFixture(): Promise<TenantFixture> {
  return prisma.$transaction(
    async (tx) => createTenantFixture(tx),
    transactionOptions
  );
}

// ----------------------------------------
// Clean up committed test fixtures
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

    await tx.idempotencyRecord.deleteMany({
      where: { organizationId },
    });

    await tx.auditEvent.deleteMany({
      where: { organizationId },
    });

    await tx.activityEvent.deleteMany({
      where: { organizationId },
    });

    await tx.workflowRule.deleteMany({
      where: { organizationId },
    });

    await tx.attachment.deleteMany({
      where: { organizationId },
    });

    await tx.comment.deleteMany({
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

    await tx.invitation.deleteMany({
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
// Reusable activity event creation
// ----------------------------------------

async function createActivityEvent(
  tx: Prisma.TransactionClient,
  fixture: TenantFixture,
  eventKey: string
) {
  return tx.activityEvent.create({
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
        status: fixture.task.status,
      },
      newData: {
        status: "IN_PROGRESS",
      },
    },
  });
}

// ----------------------------------------
// Reusable outbox event creation
// ----------------------------------------

async function createOutboxEvent(
  tx: Prisma.TransactionClient,
  fixture: TenantFixture,
  eventKey: string
) {
  return tx.outboxEvent.create({
    data: {
      organizationId: fixture.organization.id,
      eventKey,
      eventType: "TASK_STATUS_CHANGED",
      aggregateType: "TASK",
      aggregateId: fixture.task.id,
      payload: {
        taskId: fixture.task.id,
        organizationId: fixture.organization.id,
        status: "IN_PROGRESS",
      },
    },
  });
}

// ----------------------------------------
// Transaction integration tests
// ----------------------------------------

describe("PostgreSQL Transaction Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. Successful transaction commit
  // ----------------------------------------

  it("should persist records after a successful transaction commit", async () => {
    const fixture = await createCommittedFixture();

    try {
      const user = await prisma.user.findUnique({
        where: { id: fixture.user.id },
      });

      const organization =
        await prisma.organization.findUnique({
          where: { id: fixture.organization.id },
        });

      const membership =
        await prisma.membership.findUnique({
          where: { id: fixture.membership.id },
        });

      const project = await prisma.project.findUnique({
        where: { id: fixture.project.id },
      });

      const task = await prisma.task.findUnique({
        where: { id: fixture.task.id },
      });

      expect(user?.id).toBe(fixture.user.id);

      expect(organization?.id).toBe(
        fixture.organization.id
      );

      expect(membership?.organizationId).toBe(
        fixture.organization.id
      );

      expect(project?.organizationId).toBe(
        fixture.organization.id
      );

      expect(task?.projectId).toBe(
        fixture.project.id
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 2. Rollback on application error
  // ----------------------------------------

  it("should rollback newly created records when an application error occurs", async () => {
    const userId = randomUUID();
    const organizationId = randomUUID();

    const expectedError = new Error(
      "Intentional transaction rollback"
    );

    try {
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.user.create({
            data: {
              id: userId,
              name: "Rollback Test User",
              email: `${userId}@worksphere.example`,
              passwordHash: "integration-test-placeholder",
            },
          });

          await tx.organization.create({
            data: {
              id: organizationId,
              name: "Rollback Test Organization",
              slug: `rollback-${organizationId}`,
            },
          });

          throw expectedError;
        }, transactionOptions)
      ).rejects.toBe(expectedError);

      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      const organization =
        await prisma.organization.findUnique({
          where: { id: organizationId },
        });

      expect(user).toBeNull();
      expect(organization).toBeNull();
    } finally {
      await prisma.organization.deleteMany({
        where: { id: organizationId },
      });

      await prisma.user.deleteMany({
        where: { id: userId },
      });
    }
  });

  // ----------------------------------------
  // 3. Rollback on unique constraint failure
  // ----------------------------------------

  it("should rollback earlier writes when a unique constraint fails", async () => {
    const fixture = await createCommittedFixture();

    const temporaryUserId = randomUUID();

    try {
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.user.create({
            data: {
              id: temporaryUserId,
              name: "Temporary Transaction User",
              email: `${temporaryUserId}@worksphere.example`,
              passwordHash: "integration-test-placeholder",
            },
          });

          await tx.user.create({
            data: {
              name: "Duplicate Email User",
              email: fixture.user.email,
              passwordHash: "integration-test-placeholder",
            },
          });
        }, transactionOptions)
      ).rejects.toMatchObject({
        code: "P2002",
      });

      const temporaryUser =
        await prisma.user.findUnique({
          where: { id: temporaryUserId },
        });

      const originalUser =
        await prisma.user.findUnique({
          where: { id: fixture.user.id },
        });

      expect(temporaryUser).toBeNull();

      expect(originalUser?.email).toBe(
        fixture.user.email
      );
    } finally {
      await prisma.user.deleteMany({
        where: { id: temporaryUserId },
      });

      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 4. Rollback on foreign key failure
  // ----------------------------------------

  it("should rollback task changes when a related operation violates a foreign key", async () => {
    const fixture = await createCommittedFixture();

    try {
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.task.update({
            where: { id: fixture.task.id },
            data: {
              status: "IN_PROGRESS",
              version: { increment: 1 },
            },
          });

          await tx.comment.create({
            data: {
              organizationId: fixture.organization.id,
              taskId: randomUUID(),
              authorMembershipId: fixture.membership.id,
              content: "Invalid foreign key comment",
            },
          });
        }, transactionOptions)
      ).rejects.toMatchObject({
        code: "P2003",
      });

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.status).toBe(
        fixture.task.status
      );

      expect(task.version).toBe(
        fixture.task.version
      );

      const commentCount =
        await prisma.comment.count({
          where: {
            organizationId: fixture.organization.id,
          },
        });

      expect(commentCount).toBe(0);
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 5. Atomic task, activity and outbox commit
  // ----------------------------------------

  it("should atomically commit task updates, activity history and outbox events", async () => {
    const fixture = await createCommittedFixture();

    const eventKey = randomUUID();

    try {
      await prisma.$transaction(async (tx) => {
        await tx.task.update({
          where: { id: fixture.task.id },
          data: {
            status: "IN_PROGRESS",
            version: { increment: 1 },
          },
        });

        await createActivityEvent(
          tx,
          fixture,
          eventKey
        );

        await createOutboxEvent(
          tx,
          fixture,
          eventKey
        );
      }, transactionOptions);

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      const activityEvents =
        await prisma.activityEvent.findMany({
          where: {
            organizationId: fixture.organization.id,
            eventKey,
          },
        });

      const outboxEvents =
        await prisma.outboxEvent.findMany({
          where: {
            organizationId: fixture.organization.id,
            eventKey,
          },
        });

      expect(task.status).toBe("IN_PROGRESS");

      expect(task.version).toBe(
        fixture.task.version + 1
      );

      expect(activityEvents).toHaveLength(1);

      expect(activityEvents[0]?.taskId).toBe(
        fixture.task.id
      );

      expect(activityEvents[0]?.previousData).toEqual({
        status: fixture.task.status,
      });

      expect(activityEvents[0]?.newData).toEqual({
        status: "IN_PROGRESS",
      });

      expect(outboxEvents).toHaveLength(1);

      expect(outboxEvents[0]?.aggregateId).toBe(
        fixture.task.id
      );

      expect(outboxEvents[0]?.status).toBe("PENDING");
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 6. Atomic rollback of related operations
  // ----------------------------------------

  it("should rollback task updates, activity history and outbox events together", async () => {
    const fixture = await createCommittedFixture();

    const eventKey = randomUUID();

    const expectedError = new Error(
      "Intentional workflow transaction failure"
    );

    try {
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.task.update({
            where: { id: fixture.task.id },
            data: {
              status: "IN_PROGRESS",
              version: { increment: 1 },
            },
          });

          await createActivityEvent(
            tx,
            fixture,
            eventKey
          );

          await createOutboxEvent(
            tx,
            fixture,
            eventKey
          );

          throw expectedError;
        }, transactionOptions)
      ).rejects.toBe(expectedError);

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.status).toBe(
        fixture.task.status
      );

      expect(task.version).toBe(
        fixture.task.version
      );

      const activityCount =
        await prisma.activityEvent.count({
          where: {
            organizationId: fixture.organization.id,
            eventKey,
          },
        });

      const outboxCount =
        await prisma.outboxEvent.count({
          where: {
            organizationId: fixture.organization.id,
            eventKey,
          },
        });

      expect(activityCount).toBe(0);
      expect(outboxCount).toBe(0);
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 7. Rollback on duplicate outbox event
  // ----------------------------------------

  it("should rollback task and activity changes when outbox insertion fails", async () => {
    const fixture = await createCommittedFixture();

    const eventKey = randomUUID();

    try {
      const existingOutboxEvent =
        await prisma.$transaction(async (tx) => {
          return createOutboxEvent(
            tx,
            fixture,
            eventKey
          );
        }, transactionOptions);

      await expect(
        prisma.$transaction(async (tx) => {
          await tx.task.update({
            where: { id: fixture.task.id },
            data: {
              status: "IN_PROGRESS",
              version: { increment: 1 },
            },
          });

          await createActivityEvent(
            tx,
            fixture,
            eventKey
          );

          // Duplicate organizationId + eventKey.
          await createOutboxEvent(
            tx,
            fixture,
            eventKey
          );
        }, transactionOptions)
      ).rejects.toMatchObject({
        code: "P2002",
      });

      const task =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(task.status).toBe(
        fixture.task.status
      );

      expect(task.version).toBe(
        fixture.task.version
      );

      const activityCount =
        await prisma.activityEvent.count({
          where: {
            organizationId: fixture.organization.id,
            eventKey,
          },
        });

      expect(activityCount).toBe(0);

      const outboxEvents =
        await prisma.outboxEvent.findMany({
          where: {
            organizationId: fixture.organization.id,
            eventKey,
          },
        });

      expect(outboxEvents).toHaveLength(1);

      expect(outboxEvents[0]?.id).toBe(
        existingOutboxEvent.id
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });

  // ----------------------------------------
  // 8. Database usability after rollback
  // ----------------------------------------

  it("should allow successful transactions after a failed transaction", async () => {
    const fixture = await createCommittedFixture();

    const expectedError = new Error(
      "Intentional first transaction failure"
    );

    try {
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.task.update({
            where: { id: fixture.task.id },
            data: {
              title: "Rolled Back Task Title",
            },
          });

          throw expectedError;
        }, transactionOptions)
      ).rejects.toBe(expectedError);

      const rolledBackTask =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(rolledBackTask.title).toBe(
        fixture.task.title
      );

      await prisma.$transaction(async (tx) => {
        await tx.task.update({
          where: { id: fixture.task.id },
          data: {
            title: "Successfully Committed Task",
            version: { increment: 1 },
          },
        });
      }, transactionOptions);

      const committedTask =
        await prisma.task.findUniqueOrThrow({
          where: { id: fixture.task.id },
        });

      expect(committedTask.title).toBe(
        "Successfully Committed Task"
      );

      expect(committedTask.version).toBe(
        fixture.task.version + 1
      );
    } finally {
      await cleanupFixture(fixture);
    }
  });
});
