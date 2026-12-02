import { UnrecoverableError } from "bullmq";
import { z } from "zod";
import { prisma } from "../../../config/database";
import {
  decryptInvitationToken,
} from "../../invitations/utils/invitation-encryption.util";
import {
  hashInvitationToken,
} from "../../invitations/utils/invitation-token.util";
import {
  sendEmail,
} from "../../email/services/email.service";
import {
  isEmailEnabled,
  getEmailConfig,
} from "../../email/config/email.config";
import {
  invitationEmail,
} from "../../email/templates/email.templates";
export const invitationEmailJobSchema = z.strictObject({
  organizationId: z.uuid(),
  invitationId: z.uuid(),
  outboxEventId: z.uuid(),
});
export type InvitationEmailJobData =
  z.infer<typeof invitationEmailJobSchema>;
export async function processInvitationEmail(
  input: unknown
): Promise<void> {
  const parsed = invitationEmailJobSchema.safeParse(input);
  if (!parsed.success) {
    throw new UnrecoverableError(
      "INVALID_INVITATION_EMAIL_JOB"
    );
  }
  const data = parsed.data;
  if (!isEmailEnabled()) {
    throw new Error("EMAIL_DELIVERY_DISABLED");
  }
  getEmailConfig();
  const invitation = await prisma.invitation.findFirst({
    where: {
      id: data.invitationId,
      organizationId: data.organizationId,
      status: "PENDING",
      expiresAt: {
        gt: new Date(),
      },
      organization: {
        isActive: true,
      },
      invitedBy: {
        isActive: true,
        role: "ORGANIZATION_OWNER",
        user: {
          isActive: true,
        },
      },
    },
    include: {
      organization: true,
    },
  });
  if (!invitation) {
    return;
  }
  const event = await prisma.outboxEvent.findFirst({
    where: {
      id: data.outboxEventId,
      organizationId: data.organizationId,
      aggregateId: data.invitationId,
      eventType: "invitation.email.requested",
    },
  });
  if (!event) {
    throw new UnrecoverableError(
      "INVITATION_EMAIL_EVENT_NOT_FOUND"
    );
  }
  const payload = z.object({
    encryptedToken: z.string().optional(),
    deliveryState: z.enum([
      "PROCESSING",
      "SENT",
      "UNCERTAIN",
      "CANCELLED",
    ]).optional(),
  }).safeParse(event.payload);
  if (!payload.success) {
    throw new UnrecoverableError(
      "INVALID_INVITATION_EMAIL_PAYLOAD"
    );
  }
  if (
    payload.data.deliveryState === "SENT" ||
    payload.data.deliveryState === "CANCELLED"
  ) {
    return;
  }
  if (payload.data.deliveryState) {
    throw new UnrecoverableError(
      "INVITATION_EMAIL_DELIVERY_UNCERTAIN"
    );
  }
  if (!payload.data.encryptedToken) {
    throw new UnrecoverableError(
      "INVITATION_ENCRYPTED_TOKEN_MISSING"
    );
  }
  if (event.status !== "PROCESSED") {
    throw new Error("INVITATION_OUTBOX_NOT_READY");
  }
  const token = decryptInvitationToken(
    payload.data.encryptedToken,
    data.organizationId,
    data.invitationId
  );
  if (hashInvitationToken(token) !== invitation.tokenHash) {
    throw new UnrecoverableError(
      "INVITATION_TOKEN_MISMATCH"
    );
  }
  const frontendUrl = z.url().parse(
    process.env.INVITATION_FRONTEND_URL
  );
  const acceptanceUrl = new URL(
    "/invitations/accept",
    frontendUrl
  );
  if (
    acceptanceUrl.protocol !== "https:" &&
    !(
      acceptanceUrl.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(
        acceptanceUrl.hostname
      )
    )
  ) {
    throw new Error("INVALID_INVITATION_FRONTEND_URL");
  }
  acceptanceUrl.hash = new URLSearchParams({
    token,
  }).toString();
  const template = invitationEmail(
    invitation.organization.name,
    acceptanceUrl.toString()
  );
  const claimed = await prisma.outboxEvent.updateMany({
    where: {
      id: event.id,
      organizationId: data.organizationId,
      payload: {
        equals: event.payload as object,
      },
    },
    data: {
      payload: {
        eventType: "invitation.email.requested",
        invitationId: invitation.id,
        encryptedToken: payload.data.encryptedToken,
        deliveryState: "PROCESSING",
      },
    },
  });
  if (claimed.count !== 1) {
    throw new Error("INVITATION_EMAIL_CLAIM_CONFLICT");
  }
  try {
    await sendEmail({
      to: invitation.email,
      subject: template.subject,
      text: template.text,
      messageId: invitation.id,
    });
  } catch {
    await prisma.outboxEvent.updateMany({
      where: {
        id: event.id,
        organizationId: data.organizationId,
      },
      data: {
        payload: {
          eventType: "invitation.email.requested",
          invitationId: invitation.id,
          deliveryState: "UNCERTAIN",
        },
      },
    });
    throw new UnrecoverableError(
      "INVITATION_EMAIL_DELIVERY_UNCERTAIN"
    );
  }
  await prisma.outboxEvent.updateMany({
    where: {
      id: event.id,
      organizationId: data.organizationId,
    },
    data: {
      payload: {
        eventType: "invitation.email.requested",
        invitationId: invitation.id,
        deliveryState: "SENT",
      },
    },
  });
}
