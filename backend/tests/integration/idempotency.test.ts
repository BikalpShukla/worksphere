
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import {
  randomUUID,
  createHash,
} from "node:crypto";

import type { Prisma } from "../../src/generated/prisma/client";

import {
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  withTestTransaction,
  type TenantFixture,
} from "./helpers/fixtures.helper";

// ----------------------------------------
// Request hash generation
// ----------------------------------------

function generateRequestHash(payload: string): string {
  return createHash("sha256")
    .update(payload)
    .digest("hex");
}

// ----------------------------------------
// Idempotency record helper
// ----------------------------------------

function createIdempotencyRecord(
  tx: Prisma.TransactionClient,
  fixture: TenantFixture,
  idempotencyKey: string,
  operation = "CREATE_TASK",
  requestHash = generateRequestHash("test-request")
) {
  return tx.idempotencyRecord.create({
    data: {
      organizationId: fixture.organization.id,
      actorMembershipId: fixture.membership.id,
      idempotencyKey,
      operation,
      requestHash,
      expiresAt: new Date(Date.now() + 86400000),
    },
  });
}

// ----------------------------------------
// Activity event helper
// ----------------------------------------

function createActivityEvent(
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
      eventType: "TASK_CREATED",
      entityType: "TASK",
      entityId: fixture.task.id,
      eventKey,
    },
  });
}

// ----------------------------------------
// Outbox event helper
// ----------------------------------------

function createOutboxEvent(
  tx: Prisma.TransactionClient,
  fixture: TenantFixture,
  eventKey: string
) {
  return tx.outboxEvent.create({
    data: {
      organizationId: fixture.organization.id,
      eventKey,
      eventType: "TASK_CREATED",
      aggregateType: "TASK",
      aggregateId: fixture.task.id,
      payload: {
        taskId: fixture.task.id,
        organizationId: fixture.organization.id,
      },
    },
  });
}

// ----------------------------------------
// Notification helper
// ----------------------------------------

function createNotification(
  tx: Prisma.TransactionClient,
  fixture: TenantFixture,
  deduplicationKey: string,
  channel: "IN_APP" | "EMAIL" = "IN_APP",
  recipientMembershipId = fixture.membership.id
) {
  return tx.notification.create({
    data: {
      organizationId: fixture.organization.id,
      recipientMembershipId,
      type: "TASK_CREATED",
      channel,
      title: "Integration Test Notification",
      message: "Task created successfully",
      deduplicationKey,
    },
  });
}

// ----------------------------------------
// Integration tests
// ----------------------------------------

describe("PostgreSQL Idempotency and Deduplication Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. Valid idempotency record
  // ----------------------------------------

  it("should create a valid idempotency record", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const key = randomUUID();

      const record = await createIdempotencyRecord(
        tx,
        fixture,
        key
      );

      expect(record.idempotencyKey).toBe(key);

      expect(record.organizationId).toBe(
        fixture.organization.id
      );

      expect(record.actorMembershipId).toBe(
        fixture.membership.id
      );

      expect(record.operation).toBe("CREATE_TASK");

      expect(record.status).toBe("PROCESSING");

      expect(record.requestHash).toHaveLength(64);
    });
  });

  // ----------------------------------------
  // 2. Duplicate request prevention
  // ----------------------------------------

  it("should reject duplicate idempotency keys for the same actor and operation", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const key = randomUUID();

      await createIdempotencyRecord(tx, fixture, key);

      await expect(
        createIdempotencyRecord(tx, fixture, key)
      ).rejects.toMatchObject({
        code: "P2002",
      });
    });
  });

  // ----------------------------------------
  // 3. Same key with different payload
  // ----------------------------------------

  it("should reject reuse of an idempotency key with a different request hash", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const key = randomUUID();

      const firstHash = generateRequestHash(
        "original-payload"
      );

      const secondHash = generateRequestHash(
        "modified-payload"
      );

      expect(firstHash).not.toBe(secondHash);

      await createIdempotencyRecord(
        tx,
        fixture,
        key,
        "CREATE_TASK",
        firstHash
      );

      await expect(
        createIdempotencyRecord(
          tx,
          fixture,
          key,
          "CREATE_TASK",
          secondHash
        )
      ).rejects.toMatchObject({
        code: "P2002",
      });
    });
  });

  // ----------------------------------------
  // 4. Operation-level key isolation
  // ----------------------------------------

  it("should allow the same idempotency key for different operations", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const key = randomUUID();

      const first = await createIdempotencyRecord(
        tx,
        fixture,
        key,
        "CREATE_TASK"
      );

      const second = await createIdempotencyRecord(
        tx,
        fixture,
        key,
        "UPDATE_TASK"
      );

      expect(first.id).not.toBe(second.id);

      expect(first.idempotencyKey).toBe(
        second.idempotencyKey
      );
    });
  });

  // ----------------------------------------
  // 5. Tenant-level key isolation
  // ----------------------------------------

  it("should allow the same idempotency key in different tenants", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      const key = randomUUID();

      const first = await createIdempotencyRecord(
        tx,
        a,
        key
      );

      const second = await createIdempotencyRecord(
        tx,
        b,
        key
      );

      expect(first.id).not.toBe(second.id);

      expect(first.organizationId).not.toBe(
        second.organizationId
      );
    });
  });

  // ----------------------------------------
  // 6. Completed response persistence
  // ----------------------------------------

  it("should store and retrieve a completed idempotent response", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      const record = await createIdempotencyRecord(
        tx,
        fixture,
        randomUUID()
      );

      const responseBody = {
        success: true,
        taskId: fixture.task.id,
      };

      await tx.idempotencyRecord.update({
        where: {
          id: record.id,
        },
        data: {
          status: "COMPLETED",
          responseStatus: 201,
          responseBody,
          lockedUntil: null,
        },
      });

      const saved =
        await tx.idempotencyRecord.findUniqueOrThrow({
          where: {
            id: record.id,
          },
        });

      expect(saved.status).toBe("COMPLETED");
      expect(saved.responseStatus).toBe(201);
      expect(saved.responseBody).toEqual(responseBody);
      expect(saved.lockedUntil).toBeNull();
    });
  });

  // ----------------------------------------
  // 7. Duplicate activity event
  // ----------------------------------------

  it("should reject duplicate activity event keys in the same tenant", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const eventKey = randomUUID();

      await createActivityEvent(
        tx,
        fixture,
        eventKey
      );

      await expect(
        createActivityEvent(
          tx,
          fixture,
          eventKey
        )
      ).rejects.toMatchObject({
        code: "P2002",
      });
    });
  });

  // ----------------------------------------
  // 8. Activity event tenant isolation
  // ----------------------------------------

  it("should allow the same activity event key in different tenants", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      const eventKey = randomUUID();

      const first = await createActivityEvent(
        tx,
        a,
        eventKey
      );

      const second = await createActivityEvent(
        tx,
        b,
        eventKey
      );

      expect(first.id).not.toBe(second.id);

      expect(first.organizationId).not.toBe(
        second.organizationId
      );
    });
  });

  // ----------------------------------------
  // 9. Duplicate outbox event
  // ----------------------------------------

  it("should reject duplicate outbox event keys in the same tenant", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const eventKey = randomUUID();

      await createOutboxEvent(
        tx,
        fixture,
        eventKey
      );

      await expect(
        createOutboxEvent(
          tx,
          fixture,
          eventKey
        )
      ).rejects.toMatchObject({
        code: "P2002",
      });
    });
  });

  // ----------------------------------------
  // 10. Outbox event tenant isolation
  // ----------------------------------------

  it("should allow the same outbox event key in different tenants", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      const eventKey = randomUUID();

      const first = await createOutboxEvent(
        tx,
        a,
        eventKey
      );

      const second = await createOutboxEvent(
        tx,
        b,
        eventKey
      );

      expect(first.id).not.toBe(second.id);

      expect(first.organizationId).not.toBe(
        second.organizationId
      );
    });
  });

  // ----------------------------------------
  // 11. Duplicate notification prevention
  // ----------------------------------------

  it("should reject duplicate notifications for the same recipient and channel", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const key = randomUUID();

      await createNotification(tx, fixture, key);

      await expect(
        createNotification(tx, fixture, key)
      ).rejects.toMatchObject({
        code: "P2002",
      });
    });
  });

  // ----------------------------------------
  // 12. Notification channel isolation
  // ----------------------------------------

  it("should allow the same notification key for different channels", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);
      const key = randomUUID();

      const inApp = await createNotification(
        tx,
        fixture,
        key,
        "IN_APP"
      );

      const email = await createNotification(
        tx,
        fixture,
        key,
        "EMAIL"
      );

      expect(inApp.id).not.toBe(email.id);
      expect(inApp.channel).toBe("IN_APP");
      expect(email.channel).toBe("EMAIL");
    });
  });

  // ----------------------------------------
  // 13. Notification tenant isolation
  // ----------------------------------------

  it("should allow the same notification key in different tenants", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      const key = randomUUID();

      const first = await createNotification(
        tx,
        a,
        key
      );

      const second = await createNotification(
        tx,
        b,
        key
      );

      expect(first.id).not.toBe(second.id);

      expect(first.organizationId).not.toBe(
        second.organizationId
      );
    });
  });

  // ----------------------------------------
  // 14. Recipient-level deduplication
  // ----------------------------------------

  it("should allow the same notification key for different recipients in one tenant", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      const user = await tx.user.create({
        data: {
          name: "Second Notification Recipient",
          email: `${randomUUID()}@worksphere.example`,
          passwordHash: "integration-test-placeholder",
        },
      });

      const membership = await tx.membership.create({
        data: {
          organizationId: fixture.organization.id,
          userId: user.id,
          role: "TEAM_MEMBER",
        },
      });

      const key = randomUUID();

      const first = await createNotification(
        tx,
        fixture,
        key
      );

      const second = await createNotification(
        tx,
        fixture,
        key,
        "IN_APP",
        membership.id
      );

      expect(first.id).not.toBe(second.id);

      expect(first.recipientMembershipId).not.toBe(
        second.recipientMembershipId
      );
    });
  });

  // ----------------------------------------
  // 15. Actor-level idempotency isolation
  // ----------------------------------------

  it("should allow the same idempotency key for different actors in one tenant", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      const user = await tx.user.create({
        data: {
          name: "Second Request Actor",
          email: `${randomUUID()}@worksphere.example`,
          passwordHash: "integration-test-placeholder",
        },
      });

      const membership = await tx.membership.create({
        data: {
          organizationId: fixture.organization.id,
          userId: user.id,
          role: "TEAM_MEMBER",
        },
      });

      const key = randomUUID();

      const first = await createIdempotencyRecord(
        tx,
        fixture,
        key
      );

      const second = await createIdempotencyRecord(
        tx,
        {
          ...fixture,
          user,
          membership,
        },
        key
      );

      expect(first.id).not.toBe(second.id);

      expect(first.actorMembershipId).not.toBe(
        second.actorMembershipId
      );

      expect(first.organizationId).toBe(
        second.organizationId
      );
    });
  });

  // ----------------------------------------
  // 16. Shared event correlation key
  // ----------------------------------------

  it("should allow one correlation key across activity, outbox and notification records", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      const eventKey = randomUUID();

      const activity = await createActivityEvent(
        tx,
        fixture,
        eventKey
      );

      const outbox = await createOutboxEvent(
        tx,
        fixture,
        eventKey
      );

      const notification = await createNotification(
        tx,
        fixture,
        eventKey
      );

      expect(activity.eventKey).toBe(eventKey);
      expect(outbox.eventKey).toBe(eventKey);

      expect(notification.deduplicationKey).toBe(
        eventKey
      );

      expect(activity.organizationId).toBe(
        outbox.organizationId
      );

      expect(notification.organizationId).toBe(
        activity.organizationId
      );
    });
  });
});
