
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomUUID } from "node:crypto";

import { Prisma } from "../../src/generated/prisma/client";

import {
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  withTestTransaction,
  type TenantFixture,
} from "./helpers/fixtures.helper";

type ConstraintTestCase = {
  constraint: string;
  query: (fixture: TenantFixture) => Prisma.Sql;
};

const constraintTests: ConstraintTestCase[] = [
  // ----------------------------------------
  // 1. User constraints (3)
  // ----------------------------------------

  {
    constraint: "users_name_not_empty",
    query: (f) => Prisma.sql`
      UPDATE users
      SET name = '   '
      WHERE id = ${f.user.id}::uuid
    `,
  },

  {
    constraint: "users_email_normalized",
    query: (f) => Prisma.sql`
      UPDATE users
      SET email = 'INVALID@EXAMPLE.COM'
      WHERE id = ${f.user.id}::uuid
    `,
  },

  {
    constraint: "users_password_hash_not_empty",
    query: (f) => Prisma.sql`
      UPDATE users
      SET "passwordHash" = ''
      WHERE id = ${f.user.id}::uuid
    `,
  },

  // ----------------------------------------
  // 2. Organization constraints (2)
  // ----------------------------------------

  {
    constraint: "organizations_name_not_empty",
    query: (f) => Prisma.sql`
      UPDATE organizations
      SET name = ''
      WHERE id = ${f.organization.id}::uuid
    `,
  },

  {
    constraint: "organizations_slug_not_empty",
    query: (f) => Prisma.sql`
      UPDATE organizations
      SET slug = '   '
      WHERE id = ${f.organization.id}::uuid
    `,
  },

  // ----------------------------------------
  // 3. Team constraints (1)
  // ----------------------------------------

  {
    constraint: "teams_name_not_empty",
    query: (f) => Prisma.sql`
      UPDATE teams
      SET name = ''
      WHERE id = ${f.team.id}::uuid
    `,
  },

  // ----------------------------------------
  // 4. Project constraints (3)
  // ----------------------------------------

  {
    constraint: "projects_name_not_empty",
    query: (f) => Prisma.sql`
      UPDATE projects
      SET name = ''
      WHERE id = ${f.project.id}::uuid
    `,
  },

  {
    constraint: "projects_key_not_empty",
    query: (f) => Prisma.sql`
      UPDATE projects
      SET key = ''
      WHERE id = ${f.project.id}::uuid
    `,
  },

  {
    constraint: "projects_valid_dates",
    query: (f) => Prisma.sql`
      UPDATE projects
      SET
        "startDate" = DATE '2030-02-01',
        "dueDate" = DATE '2030-01-01'
      WHERE id = ${f.project.id}::uuid
    `,
  },

  // ----------------------------------------
  // 5. Milestone constraints (2)
  // ----------------------------------------

  {
    constraint: "milestones_name_not_empty",
    query: (f) => Prisma.sql`
      UPDATE milestones
      SET name = ''
      WHERE id = ${f.milestone.id}::uuid
    `,
  },

  {
    constraint: "milestones_valid_dates",
    query: (f) => Prisma.sql`
      UPDATE milestones
      SET
        "startDate" = DATE '2030-02-01',
        "dueDate" = DATE '2030-01-01'
      WHERE id = ${f.milestone.id}::uuid
    `,
  },

  // ----------------------------------------
  // 6. Task constraints (4)
  // ----------------------------------------

  {
    constraint: "tasks_title_not_empty",
    query: (f) => Prisma.sql`
      UPDATE tasks
      SET title = '   '
      WHERE id = ${f.task.id}::uuid
    `,
  },

  {
    constraint: "tasks_positive_version",
    query: (f) => Prisma.sql`
      UPDATE tasks
      SET version = 0
      WHERE id = ${f.task.id}::uuid
    `,
  },

  {
    constraint: "tasks_no_self_parent",
    query: (f) => Prisma.sql`
      UPDATE tasks
      SET "parentTaskId" = id
      WHERE id = ${f.task.id}::uuid
    `,
  },

  {
    constraint: "tasks_valid_dates",
    query: (f) => Prisma.sql`
      UPDATE tasks
      SET
        "startDate" = DATE '2030-02-01',
        "dueDate" = DATE '2030-01-01'
      WHERE id = ${f.task.id}::uuid
    `,
  },
];

describe("PostgreSQL CHECK Constraint Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // Reusable CHECK violation assertion
  // ----------------------------------------

  async function expectCheckViolation(
    constraint: string,
    operation: () => Promise<void>
  ): Promise<void> {
    try {
      await operation();
    } catch (error) {
      expect(error).toBeInstanceOf(
        Prisma.PrismaClientKnownRequestError
      );

      expect(error).toMatchObject({
        code: "P2010",
      });

      const details = JSON.stringify(
        (error as Prisma.PrismaClientKnownRequestError).meta
      );

      expect(details).toContain("23514");
      expect(details).toContain(constraint);

      return;
    }

    throw new Error(
      `Expected CHECK constraint violation: ${constraint}`
    );
  }

  // ----------------------------------------
  // 7. Core entity constraints (15 tests)
  // ----------------------------------------

  it.each(constraintTests)(
    "should enforce $constraint",
    async ({ constraint, query }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const fixture = await createTenantFixture(tx);

            await tx.$executeRaw(query(fixture));
          })
      );
    }
  );

  // ----------------------------------------
  // 8. Invitation constraints (3 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "invitations_email_normalized",
      update: Prisma.sql`email = 'INVALID@EXAMPLE.COM'`,
    },
    {
      constraint: "invitations_valid_expiry",
      update: Prisma.sql`"expiresAt" = "createdAt"`,
    },
    {
      constraint: "invitations_acceptance_consistency",
      update: Prisma.sql`status = 'ACCEPTED'::"InvitationStatus"`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const invitation = await tx.invitation.create({
              data: {
                organizationId: f.organization.id,
                invitedByMembershipId: f.membership.id,
                email: `invite-${randomUUID()}@example.com`,
                role: "TEAM_MEMBER",
                status: "PENDING",
                tokenHash: randomUUID(),
                expiresAt: new Date(Date.now() + 86400000),
              },
            });

            await tx.$executeRaw`
              UPDATE invitations
              SET ${update}
              WHERE id = ${invitation.id}::uuid
            `;
          })
      );
    }
  );

  // ----------------------------------------
  // 9. Comment constraints (1 test)
  // ----------------------------------------

  it("should enforce comments_content_not_empty", async () => {
    await expectCheckViolation(
      "comments_content_not_empty",
      () =>
        withTestTransaction(async (tx) => {
          const f = await createTenantFixture(tx);

          const comment = await tx.comment.create({
            data: {
              organizationId: f.organization.id,
              taskId: f.task.id,
              authorMembershipId: f.membership.id,
              content: "Valid integration comment",
            },
          });

          await tx.$executeRaw`
            UPDATE comments
            SET content = ''
            WHERE id = ${comment.id}::uuid
          `;
        })
    );
  });

  // ----------------------------------------
  // 10. Attachment constraints (2 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "attachments_filename_not_empty",
      update: Prisma.sql`"fileName" = ''`,
    },
    {
      constraint: "attachments_positive_file_size",
      update: Prisma.sql`"fileSize" = 0`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const attachment = await tx.attachment.create({
              data: {
                organizationId: f.organization.id,
                taskId: f.task.id,
                uploadedByMembershipId: f.membership.id,
                fileName: "integration.txt",
                storageKey: `integration/${randomUUID()}.txt`,
                mimeType: "text/plain",
                fileSize: 100n,
              },
            });

            await tx.$executeRaw`
              UPDATE attachments
              SET ${update}
              WHERE id = ${attachment.id}::uuid
            `;
          })
      );
    }
  );

  // ----------------------------------------
  // 11. Activity event constraints (1 test)
  // ----------------------------------------

  it("should enforce activity_events_task_requires_project", async () => {
    await expectCheckViolation(
      "activity_events_task_requires_project",
      () =>
        withTestTransaction(async (tx) => {
          const f = await createTenantFixture(tx);

          const event = await tx.activityEvent.create({
            data: {
              organizationId: f.organization.id,
              projectId: f.project.id,
              taskId: f.task.id,
              actorMembershipId: f.membership.id,
              eventType: "TASK_CREATED",
              entityType: "TASK",
              entityId: f.task.id,
              eventKey: randomUUID(),
            },
          });

          await tx.$executeRaw`
            UPDATE activity_events
            SET "projectId" = NULL
            WHERE id = ${event.id}::uuid
          `;
        })
    );
  });

  // ----------------------------------------
  // 12. Audit event constraints (1 test)
  // ----------------------------------------

  it("should enforce audit_events_membership_requires_org", async () => {
    await expectCheckViolation(
      "audit_events_membership_requires_org",
      () =>
        withTestTransaction(async (tx) => {
          const f = await createTenantFixture(tx);

          const event = await tx.auditEvent.create({
            data: {
              organizationId: f.organization.id,
              actorUserId: f.user.id,
              actorMembershipId: f.membership.id,
              action: "TASK_CREATED",
              resourceType: "TASK",
              resourceId: f.task.id,
              outcome: "SUCCESS",
              requestId: randomUUID(),
            },
          });

          await tx.$executeRaw`
            UPDATE audit_events
            SET "organizationId" = NULL
            WHERE id = ${event.id}::uuid
          `;
        })
    );
  });

  // ----------------------------------------
  // 13. Refresh token constraints (2 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "refresh_tokens_valid_expiry",
      update: Prisma.sql`"expiresAt" = "createdAt"`,
    },
    {
      constraint: "refresh_tokens_no_self_replacement",
      update: Prisma.sql`"replacedByTokenId" = id`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const token = await tx.refreshToken.create({
              data: {
                userId: f.user.id,
                familyId: randomUUID(),
                tokenHash: randomUUID(),
                expiresAt: new Date(Date.now() + 86400000),
              },
            });

            await tx.$executeRaw`
              UPDATE refresh_tokens
              SET ${update}
              WHERE id = ${token.id}::uuid
            `;
          })
      );
    }
  );

  // ----------------------------------------
  // 14. Workflow rule constraints (2 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "workflow_rules_name_not_empty",
      update: Prisma.sql`name = ''`,
    },
    {
      constraint: "workflow_rules_positive_version",
      update: Prisma.sql`version = 0`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const rule = await tx.workflowRule.create({
              data: {
                organizationId: f.organization.id,
                projectId: f.project.id,
                createdByMembershipId: f.membership.id,
                name: "Integration Workflow",
                triggerType: "TASK_COMPLETED",
                conditions: {},
                actions: [],
                isActive: false,
              },
            });

            await tx.$executeRaw`
              UPDATE workflow_rules
              SET ${update}
              WHERE id = ${rule.id}::uuid
            `;
          })
      );
    }
  );

  // ----------------------------------------
  // 15. Notification constraints (3 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "notifications_title_not_empty",
      update: Prisma.sql`title = ''`,
    },
    {
      constraint: "notifications_message_not_empty",
      update: Prisma.sql`message = ''`,
    },
    {
      constraint: "notifications_dedup_key_not_empty",
      update: Prisma.sql`"deduplicationKey" = ''`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const notification = await tx.notification.create({
              data: {
                organizationId: f.organization.id,
                recipientMembershipId: f.membership.id,
                type: "TASK_CREATED",
                channel: "IN_APP",
                title: "Integration Notification",
                message: "Valid notification message",
                deduplicationKey: randomUUID(),
              },
            });

            await tx.$executeRaw`
              UPDATE notifications
              SET ${update}
              WHERE id = ${notification.id}::uuid
            `;
          })
      );
    }
  );

  // ----------------------------------------
  // 16. Outbox event constraints (3 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "outbox_events_valid_attempts",
      update: Prisma.sql`attempts = -1`,
    },
    {
      constraint: "outbox_events_valid_max_attempts",
      update: Prisma.sql`"maxAttempts" = 0`,
    },
    {
      constraint: "outbox_events_attempt_limit",
      update: Prisma.sql`attempts = "maxAttempts" + 1`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const event = await tx.outboxEvent.create({
              data: {
                organizationId: f.organization.id,
                eventKey: randomUUID(),
                eventType: "TASK_CREATED",
                aggregateType: "TASK",
                aggregateId: f.task.id,
                payload: {
                  taskId: f.task.id,
                },
                attempts: 0,
                maxAttempts: 5,
              },
            });

            await tx.$executeRaw`
              UPDATE outbox_events
              SET ${update}
              WHERE id = ${event.id}::uuid
            `;
          })
      );
    }
  );

  // ----------------------------------------
  // 17. Idempotency record constraints (3 tests)
  // ----------------------------------------

  it.each([
    {
      constraint: "idempotency_records_key_not_empty",
      update: Prisma.sql`"idempotencyKey" = ''`,
    },
    {
      constraint: "idempotency_records_valid_expiry",
      update: Prisma.sql`"expiresAt" = "createdAt"`,
    },
    {
      constraint: "idempotency_records_valid_response_status",
      update: Prisma.sql`"responseStatus" = 600`,
    },
  ])(
    "should enforce $constraint",
    async ({ constraint, update }) => {
      await expectCheckViolation(
        constraint,
        () =>
          withTestTransaction(async (tx) => {
            const f = await createTenantFixture(tx);

            const record = await tx.idempotencyRecord.create({
              data: {
                organizationId: f.organization.id,
                actorMembershipId: f.membership.id,
                idempotencyKey: randomUUID(),
                operation: "CREATE_TASK",
                requestHash: "a".repeat(64),
                status: "PROCESSING",
                expiresAt: new Date(Date.now() + 86400000),
              },
            });

            await tx.$executeRaw`
              UPDATE idempotency_records
              SET ${update}
              WHERE id = ${record.id}::uuid
            `;
          })
      );
    }
  );
});
