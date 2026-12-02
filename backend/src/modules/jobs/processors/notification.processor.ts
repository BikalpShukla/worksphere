import { UnrecoverableError } from "bullmq";
import { prisma } from "../../../config/database";
import {
  notificationJobSchema,
} from "../types/job.types";
import {
  sendEmail,
} from "../../email/services/email.service";
import {
  isEmailEnabled,
} from "../../email/config/email.config";
import {
  notificationEmail,
} from "../../email/templates/email.templates";
export async function processNotification(
  input: unknown
): Promise<void> {
  const parsed =
    notificationJobSchema.safeParse(input);
  if (!parsed.success) {
    throw new UnrecoverableError(
      "INVALID_NOTIFICATION_JOB"
    );
  }
  const data = parsed.data;
  const email = await prisma.$transaction(
    async (tx) => {
      const notification =
        await tx.notification.findFirst({
          where: {
            id: data.notificationId,
            organizationId: data.organizationId,
          },
          include: {
            recipient: {
              include: {
                organization: true,
                user: true,
              },
            },
          },
        });
      if (!notification) {
        throw new UnrecoverableError(
          "NOTIFICATION_NOT_FOUND"
        );
      }
      if (
        notification.status === "SENT" ||
        notification.status === "CANCELLED"
      ) {
        return null;
      }
      if (
        notification.scheduledAt &&
        notification.scheduledAt > new Date()
      ) {
        throw new Error("NOTIFICATION_NOT_DUE");
      }
      const recipientActive =
        notification.recipient.isActive &&
        notification.recipient.organization.isActive &&
        notification.recipient.user.isActive;
      const where = {
        id: notification.id,
        organizationId: data.organizationId,
      };
      if (!recipientActive) {
        await tx.notification.updateMany({
          where,
          data: {
            status: "CANCELLED",
            failureReason: null,
          },
        });
        return null;
      }
      if (notification.channel === "IN_APP") {
        await tx.notification.updateMany({
          where,
          data: {
            status: "SENT",
            sentAt: new Date(),
            failureReason: null,
          },
        });
        return null;
      }
      if (
        !isEmailEnabled() ||
        !notification.recipient.user.emailVerifiedAt
      ) {
        await tx.notification.updateMany({
          where,
          data: {
            status: "CANCELLED",
            failureReason: !isEmailEnabled()
              ? "EMAIL_DELIVERY_DISABLED"
              : "EMAIL_NOT_VERIFIED",
          },
        });
        return null;
      }
      if (notification.status === "PROCESSING") {
        await tx.notification.updateMany({
          where,
          data: {
            status: "FAILED",
            failureReason: "EMAIL_DELIVERY_UNCERTAIN",
          },
        });
        return null;
      }
      if (
        notification.failureReason ===
        "EMAIL_DELIVERY_UNCERTAIN"
      ) {
        return null;
      }
      const claimed =
        await tx.notification.updateMany({
          where: {
            ...where,
            status: {
              in: ["PENDING", "FAILED"],
            },
          },
          data: {
            status: "PROCESSING",
            failureReason: null,
          },
        });
      if (claimed.count !== 1) {
        return null;
      }
      return {
        id: notification.id,
        to: notification.recipient.user.email,
        title: notification.title,
        message: notification.message,
      };
    },
    {
      isolationLevel: "Serializable",
    }
  );
  if (!email) {
    return;
  }
  const template = notificationEmail(
    email.title,
    email.message
  );
  try {
    await sendEmail({
      to: email.to,
      subject: template.subject,
      text: template.text,
      messageId: email.id,
    });
  } catch {
    await prisma.notification.updateMany({
      where: {
        id: email.id,
        organizationId: data.organizationId,
        status: "PROCESSING",
      },
      data: {
        status: "FAILED",
        failureReason: "EMAIL_DELIVERY_UNCERTAIN",
      },
    });
    throw new UnrecoverableError(
      "EMAIL_DELIVERY_UNCERTAIN"
    );
  }
  await prisma.notification.updateMany({
    where: {
      id: email.id,
      organizationId: data.organizationId,
      status: "PROCESSING",
    },
    data: {
      status: "SENT",
      sentAt: new Date(),
      failureReason: null,
    },
  });
}
