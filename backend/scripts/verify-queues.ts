import { checkRedisHealth } from "../src/config/redis";
import { createQueues } from "../src/modules/jobs/queues/queues";
async function main(): Promise<void> {
  const healthy = await checkRedisHealth();
  if (!healthy) {
    throw new Error("Redis is unavailable");
  }
  console.log("Redis connectivity: PASS");
  const queues = createQueues();
  try {
    await queues.waitUntilReady();
    console.log("Notification queue: READY");
    console.log("Reminder queue: READY");
    console.log("Analytics queue: READY");
    console.log("Dead-letter queue: READY");
    const counts = await Promise.all([
      queues.notifications.getJobCounts(),
      queues.reminders.getJobCounts(),
      queues.analytics.getJobCounts(),
      queues.deadLetter.getJobCounts(),
    ]);
    console.log("Notification jobs:", counts[0]);
    console.log("Reminder jobs:", counts[1]);
    console.log("Analytics jobs:", counts[2]);
    console.log("Dead-letter jobs:", counts[3]);
    console.log("Queue verification: PASS");
  } finally {
    await queues.close();
    console.log("Queue connections closed.");
  }
}
const timeout = setTimeout(() => {
  console.error("Queue verification timed out.");
  process.exit(1);
}, 15000);
main()
  .catch(() => {
    console.error("Queue verification: FAIL");
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(timeout);
  });
