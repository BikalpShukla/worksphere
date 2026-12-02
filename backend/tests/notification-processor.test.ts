import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";
const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  sendEmail: vi.fn(),
  isEmailEnabled: vi.fn(),
}));
vi.mock("../src/config/database", () => ({
  prisma: {
    $transaction: mocks.transaction,
    notification: {
      updateMany: mocks.updateMany,
    },
  },
}));
vi.mock(
  "../src/modules/email/services/email.service",
  () => ({
    sendEmail: mocks.sendEmail,
  })
);
vi.mock(
  "../src/modules/email/config/email.config",
  () => ({
    isEmailEnabled: mocks.isEmailEnabled,
  })
);
vi.mock(
  "../src/modules/email/templates/email.templates",
  () => ({
    notificationEmail: vi.fn(() => ({
      subject: "Test notification",
      text: "Test message",
    })),
  })
);
import {
  processNotification,
} from "../src/modules/jobs/processors/notification.processor";
const job = {
  organizationId: "11111111-1111-4111-8111-111111111111",
  notificationId: "22222222-2222-4222-8222-222222222222",
};
function notification(
  overrides: Record<string, unknown> = {}
) {
  return {
    id: job.notificationId,
    organizationId: job.organizationId,
    status: "PENDING",
    channel: "EMAIL",
    title: "Task updated",
    message: "Task status changed",
    scheduledAt: null,
    failureReason: null,
    recipient: {
      isActive: true,
      organization: {
        isActive: true,
      },
      user: {
        isActive: true,
        email: "test@example.com",
        emailVerifiedAt: new Date(),
      },
    },
    ...overrides,
  };
}
describe("Notification processor reliability", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.isEmailEnabled.mockReturnValue(true);
    mocks.sendEmail.mockResolvedValue(undefined);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.transaction.mockImplementation(
      async callback => callback({
        notification: {
          findFirst: mocks.findFirst,
          updateMany: mocks.updateMany,
        },
      })
    );
  });
  it("rejects invalid job data", async () => {
    await expect(
      processNotification({})
    ).rejects.toThrow("INVALID_NOTIFICATION_JOB");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("rejects missing notification", async () => {
    mocks.findFirst.mockResolvedValue(null);
    await expect(
      processNotification(job)
    ).rejects.toThrow("NOTIFICATION_NOT_FOUND");
  });
  it.each(["SENT", "CANCELLED"])(
    "does not redeliver %s notifications",
    async status => {
      mocks.findFirst.mockResolvedValue(
        notification({ status })
      );
      await processNotification(job);
      expect(mocks.sendEmail).not.toHaveBeenCalled();
      expect(mocks.updateMany).not.toHaveBeenCalled();
    }
  );
  it("does not send scheduled notifications early", async () => {
    mocks.findFirst.mockResolvedValue(
      notification({
        scheduledAt: new Date(Date.now() + 60000),
      })
    );
    await expect(
      processNotification(job)
    ).rejects.toThrow("NOTIFICATION_NOT_DUE");
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
  it("marks in-app notifications as sent", async () => {
    mocks.findFirst.mockResolvedValue(
      notification({ channel: "IN_APP" })
    );
    await processNotification(job);
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "SENT",
        }),
      })
    );
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
  it("sends email only once across sequential retries", async () => {
    mocks.findFirst
      .mockResolvedValueOnce(notification())
      .mockResolvedValueOnce(
        notification({ status: "SENT" })
      );
    await processNotification(job);
    await processNotification(job);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });
  it("does not send email when claim fails", async () => {
    mocks.findFirst.mockResolvedValue(notification());
    mocks.updateMany.mockResolvedValue({
      count: 0,
    });
    await processNotification(job);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
  it("does not resend uncertain email delivery", async () => {
    mocks.findFirst.mockResolvedValue(
      notification({
        status: "FAILED",
        failureReason: "EMAIL_DELIVERY_UNCERTAIN",
      })
    );
    await processNotification(job);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
  it("handles interrupted email processing", async () => {
    mocks.findFirst.mockResolvedValue(
      notification({ status: "PROCESSING" })
    );
    await processNotification(job);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          failureReason: "EMAIL_DELIVERY_UNCERTAIN",
        }),
      })
    );
  });
  it("prevents automatic resend after uncertain SMTP failure", async () => {
    mocks.findFirst
      .mockResolvedValueOnce(notification())
      .mockResolvedValueOnce(
        notification({
          status: "FAILED",
          failureReason: "EMAIL_DELIVERY_UNCERTAIN",
        })
      );
    mocks.sendEmail.mockRejectedValueOnce(
      new Error("SMTP connection interrupted")
    );
    await expect(
      processNotification(job)
    ).rejects.toThrow("EMAIL_DELIVERY_UNCERTAIN");
    await processNotification(job);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });
  it("cancels email when delivery is disabled", async () => {
    mocks.isEmailEnabled.mockReturnValue(false);
    mocks.findFirst.mockResolvedValue(notification());
    await processNotification(job);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "CANCELLED",
        }),
      })
    );
  });
});
