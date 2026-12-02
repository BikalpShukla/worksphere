import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import {
  connectTestDatabase,
  disconnectTestDatabase,
  prisma,
} from "./helpers/database.helper";
import {
  withCommittedTenantFixture,
} from "./helpers/authorization-fixtures.helper";
import type {
  TenantFixture,
} from "./helpers/fixtures.helper";
import {
  generateAccessToken,
} from "../../src/modules/auth/utils/jwt.util";
import {
  generateRefreshTokenSession,
} from "../../src/modules/auth/utils/refresh-token.util";
import {
  errorMiddleware,
} from "../../src/middlewares/error.middleware";
import taskRoutes from "../../src/modules/tasks/routes/task.routes";
const app = express();
app.use(express.json());
app.use(
  "/organizations/:organizationId/projects/:projectId/tasks",
  taskRoutes
);
app.use(errorMiddleware);
function taskListUrl(fixture: TenantFixture): string {
  return `/organizations/${fixture.organization.id}` +
    `/projects/${fixture.project.id}/tasks`;
}
function taskUrl(fixture: TenantFixture): string {
  return `${taskListUrl(fixture)}/${fixture.task.id}`;
}
async function withAuthenticatedTenant<T>(
  callback: (
    fixture: TenantFixture,
    token: string
  ) => Promise<T>
): Promise<T> {
  return withCommittedTenantFixture(async fixture => {
    const organizationId = fixture.organization.id;
    const userId = fixture.user.id;
    const session = generateRefreshTokenSession();
    try {
      await prisma.refreshToken.create({
        data: {
          userId,
          familyId: session.familyId,
          tokenHash: session.tokenHash,
          expiresAt: session.expiresAt,
        },
      });
      const access = generateAccessToken({
        userId,
        sessionId: session.familyId,
      });
      return await callback(
        fixture,
        access.accessToken
      );
    } finally {
      await prisma.$transaction(async tx => {
        const where = { organizationId };
        await tx.notification.deleteMany({ where });
        await tx.outboxEvent.deleteMany({ where });
        await tx.idempotencyRecord.deleteMany({ where });
        await tx.auditEvent.deleteMany({ where });
        await tx.activityEvent.deleteMany({ where });
        await tx.task.deleteMany({
          where: {
            organizationId,
            id: {
              not: fixture.task.id,
            },
          },
        });
        await tx.refreshToken.updateMany({
          where: {
            userId,
            replacedByTokenId: {
              not: null,
            },
          },
          data: {
            replacedByTokenId: null,
          },
        });
        await tx.refreshToken.deleteMany({
          where: { userId },
        });
      });
    }
  });
}
describe("Business Task API Integration", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });
  afterAll(async () => {
    await disconnectTestDatabase();
  });
  it("rejects unauthenticated task access", async () => {
    await withCommittedTenantFixture(async fixture => {
      const response = await request(app)
        .get(taskUrl(fixture));
      expect(response.status).toBe(401);
    });
  });
  it("reads an authorized task", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const response = await request(app)
        .get(taskUrl(fixture))
        .set("Authorization", `Bearer ${token}`);
      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe(fixture.task.id);
    });
  });
  it("rejects cross-tenant task access", async () => {
    await withAuthenticatedTenant(async (_fixture, token) => {
      await withCommittedTenantFixture(async other => {
        const response = await request(app)
          .get(taskUrl(other))
          .set("Authorization", `Bearer ${token}`);
        expect(response.status).toBe(403);
      });
    });
  });
  it("rejects task creation without an idempotency key", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const response = await request(app)
        .post(taskListUrl(fixture))
        .set("Authorization", `Bearer ${token}`)
        .send({
          title: "Missing idempotency key",
        });
      expect(response.status).toBe(400);
    });
  });
  it("creates and persists a task", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const response = await request(app)
        .post(taskListUrl(fixture))
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", randomUUID())
        .send({
          title: "Business integration task",
        });
      expect(response.status).toBe(201);
      const task = await prisma.task.findFirst({
        where: {
          id: response.body.data.id,
          organizationId: fixture.organization.id,
        },
      });
      expect(task).not.toBeNull();
      expect(task?.title).toBe("Business integration task");
    });
  });
  it("replays duplicate creation without creating another task", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const key = randomUUID();
      const title = `Idempotent task ${randomUUID()}`;
      const create = () => request(app)
        .post(taskListUrl(fixture))
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key)
        .send({ title });
      const first = await create();
      const second = await create();
      expect(first.status).toBe(201);
      expect(second.status).toBe(201);
      expect(second.body.data.id)
        .toBe(first.body.data.id);
      expect(second.headers["idempotency-replayed"])
        .toBe("true");
      const count = await prisma.task.count({
        where: {
          organizationId: fixture.organization.id,
          title,
        },
      });
      expect(count).toBe(1);
    });
  });
  it("rejects idempotency key reuse with a different payload", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const key = randomUUID();
      const create = (title: string) => request(app)
        .post(taskListUrl(fixture))
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key)
        .send({ title });
      expect((await create("First payload")).status)
        .toBe(201);
      expect((await create("Different payload")).status)
        .toBe(409);
    });
  });
  it("prevents concurrent updates from silently overwriting data", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const original = await prisma.task.findUniqueOrThrow({
        where: {
          id: fixture.task.id,
        },
      });
      const update = (title: string) => request(app)
        .patch(taskUrl(fixture))
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", randomUUID())
        .send({
          title,
          version: original.version,
        });
      const responses = await Promise.all([
        update("Concurrent update A"),
        update("Concurrent update B"),
      ]);
      expect(
        responses.map(result => result.status).sort()
      ).toEqual([200, 409]);
      const saved = await prisma.task.findUniqueOrThrow({
        where: {
          id: fixture.task.id,
        },
      });
      expect(saved.version).toBe(original.version + 1);
      const winner = responses.find(
        result => result.status === 200
      );
      expect(saved.title).toBe(winner?.body.data.title);
    });
  });
  it("replays task updates without duplicate activity or outbox events", async () => {
    await withAuthenticatedTenant(async (fixture, token) => {
      const organizationId = fixture.organization.id;
      const key = randomUUID();
      const original = await prisma.task.findUniqueOrThrow({
        where: {
          id: fixture.task.id,
        },
      });
      const update = () => request(app)
        .patch(taskUrl(fixture))
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key)
        .send({
          version: original.version,
          title: "Idempotent task update",
        });
      const first = await update();
      expect(first.status).toBe(200);
      const activityCount = await prisma.activityEvent.count({
        where: {
          organizationId,
          taskId: fixture.task.id,
        },
      });
      const outboxCount = await prisma.outboxEvent.count({
        where: { organizationId },
      });
      expect(activityCount).toBeGreaterThan(0);
      expect(outboxCount).toBeGreaterThan(0);
      const replay = await update();
      expect(replay.status).toBe(200);
      expect(replay.headers["idempotency-replayed"])
        .toBe("true");
      expect(await prisma.activityEvent.count({
        where: {
          organizationId,
          taskId: fixture.task.id,
        },
      })).toBe(activityCount);
      expect(await prisma.outboxEvent.count({
        where: { organizationId },
      })).toBe(outboxCount);
      const saved = await prisma.task.findUniqueOrThrow({
        where: {
          id: fixture.task.id,
        },
      });
      expect(saved.version).toBe(original.version + 1);
    });
  });
});
