import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";
import { Queue, Worker, QueueEvents } from "bullmq";
import { randomUUID } from "node:crypto";
import {
  connectTestDatabase,
  disconnectTestDatabase,
  prisma,
} from "./helpers/database.helper";
import {
  withCommittedTenantFixture,
} from "./helpers/authorization-fixtures.helper";
import {
  processNotification,
} from "../../src/modules/jobs/processors/notification.processor";
describe("Actual BullMQ notification retry", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });
  afterAll(async () => {
    await disconnectTestDatabase();
  });
  it("does not deliver an in-app notification twice after a job retry", async () => {
    await withCommittedTenantFixture(async fixture => {
      const organizationId = fixture.organization.id;
      const connection = {
        host: "127.0.0.1",
        port: 6380,
        maxRetriesPerRequest: null,
      };
      const queueName = `notification-retry-${randomUUID()}`;
      const prefix = "worksphere-integration-test";
      const queue = new Queue(queueName, {
        connection,
        prefix,
      });
      const events = new QueueEvents(queueName, {
        connection,
        prefix,
      });
      let executions = 0;
      let firstSentAt: Date | null = null;
      let worker: Worker | undefined;
      try {
        const notification = await prisma.notification.create({
          data: {
            organizationId,
            recipientMembershipId: fixture.membership.id,
            type: "task.updated",
            channel: "IN_APP",
            title: "Retry integration test",
            message: "Task updated",
            status: "PENDING",
            deduplicationKey: randomUUID(),
          },
        });
        await events.waitUntilReady();
        worker = new Worker(
          queueName,
          async job => {
            executions++;
            await processNotification(job.data);
            if (executions === 1) {
              const delivered =
                await prisma.notification.findUniqueOrThrow({
                  where: {
                    id: notification.id,
                  },
                });
              firstSentAt = delivered.sentAt;
              throw new Error(
                "Simulated failure after notification delivery"
              );
            }
          },
          {
            connection,
            prefix,
            concurrency: 1,
          }
        );
        await worker.waitUntilReady();
        const job = await queue.add(
          "send-notification",
          {
            organizationId,
            notificationId: notification.id,
          },
          {
            attempts: 2,
            backoff: {
              type: "fixed",
              delay: 100,
            },
          }
        );
        await job.waitUntilFinished(events, 15000);
        const delivered =
          await prisma.notification.findUniqueOrThrow({
            where: {
              id: notification.id,
            },
          });
        expect(executions).toBe(2);
        expect(delivered.status).toBe("SENT");
        expect(firstSentAt).not.toBeNull();
        expect(delivered.sentAt).toEqual(firstSentAt);
        expect(
          await prisma.notification.count({
            where: {
              organizationId,
              deduplicationKey:
                notification.deduplicationKey,
            },
          })
        ).toBe(1);
      } finally {
        await worker?.close();
        try {
          await events.close();
          await queue.obliterate({ force: true });
        } finally {
          await queue.close();
          await prisma.notification.deleteMany({
            where: {
              organizationId,
            },
          });
        }
      }
    });
  }, 30000);
});
