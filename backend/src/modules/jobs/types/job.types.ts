import { z } from "zod";

export const notificationJobSchema = z.strictObject({
  organizationId: z.uuid(),
  notificationId: z.uuid(),
});

export const reminderJobSchema = z.strictObject({
  organizationId: z.uuid(),
  projectId: z.uuid(),
  taskId: z.uuid(),

  scheduledAt: z.iso.datetime(),

  taskVersion: z.number().int().positive(),
});

export const analyticsJobSchema = z.strictObject({
  organizationId: z.uuid(),
  projectId: z.uuid(),
  outboxEventId: z.uuid(),
});

export const deadLetterJobSchema = z.strictObject({
  sourceQueue: z.string().min(1).max(100),
  sourceJobId: z.string().min(1).max(255),
  organizationId: z.uuid(),
  attemptsMade: z.number().int().nonnegative(),
  failureCode: z.string().min(1).max(100),
  failedAt: z.iso.datetime(),
});

export type NotificationJobData =
  z.infer<typeof notificationJobSchema>;

export type ReminderJobData =
  z.infer<typeof reminderJobSchema>;

export type AnalyticsJobData =
  z.infer<typeof analyticsJobSchema>;

export type DeadLetterJobData =
  z.infer<typeof deadLetterJobSchema>;