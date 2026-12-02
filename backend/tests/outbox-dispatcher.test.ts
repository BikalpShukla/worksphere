import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";
const mocks = vi.hoisted(() => ({
  claim: vi.fn(),
  processed: vi.fn(),
  failed: vi.fn(),
  recover: vi.fn(),
  enqueueNotification: vi.fn(),
}));
vi.mock(
  "../src/modules/outbox/repositories/outbox.repository",
  () => ({
    claimNextOutboxEvent: mocks.claim,
    markOutboxProcessed: mocks.processed,
    markOutboxFailed: mocks.failed,
    recoverExpiredOutboxEvents: mocks.recover,
  })
);
import {
  createOutboxDispatcher,
} from "../src/modules/outbox/services/outbox.dispatcher";
import type {
  JobProducer,
} from "../src/modules/jobs/producers/job.producer";
const event = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: "22222222-2222-4222-8222-222222222222",
  eventType: "notification.requested",
  payload: {
    eventType: "notification.requested",
    notificationId: "33333333-3333-4333-8333-333333333333",
  },
};
describe("Outbox dispatcher reliability", () => {
  let dispatcher: ReturnType<typeof createOutboxDispatcher>;
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.claim.mockResolvedValue(null);
    mocks.recover.mockResolvedValue(undefined);
    mocks.processed.mockResolvedValue(true);
    mocks.failed.mockResolvedValue(true);
    mocks.enqueueNotification.mockResolvedValue(undefined);
    dispatcher = createOutboxDispatcher({
      enqueueNotification: mocks.enqueueNotification,
      enqueueReminder: vi.fn(),
      enqueueAnalytics: vi.fn(),
      enqueueInvitationEmail: vi.fn(),
    } as unknown as JobProducer);
  });
  afterEach(async () => {
    await dispatcher.stop();
    vi.useRealTimers();
  });
  async function cycle() {
    await vi.advanceTimersByTimeAsync(1000);
  }
  it("recovers expired events before claiming jobs", async () => {
    dispatcher.start();
    await cycle();
    expect(mocks.recover).toHaveBeenCalledTimes(1);
    expect(mocks.claim).toHaveBeenCalledTimes(1);
    expect(
      mocks.recover.mock.invocationCallOrder[0]!
    ).toBeLessThan(
      mocks.claim.mock.invocationCallOrder[0]!
    );
  });
  it("publishes a notification and marks it processed", async () => {
    mocks.claim.mockResolvedValueOnce(event);
    dispatcher.start();
    await cycle();
    expect(mocks.enqueueNotification).toHaveBeenCalledWith({
      organizationId: event.organizationId,
      notificationId: event.payload.notificationId,
    });
    expect(mocks.processed).toHaveBeenCalledWith(event);
    expect(mocks.failed).not.toHaveBeenCalled();
  });
  it("records a failed publication", async () => {
    mocks.claim.mockResolvedValueOnce(event);
    mocks.enqueueNotification.mockRejectedValueOnce(
      new Error("Redis unavailable")
    );
    dispatcher.start();
    await cycle();
    expect(mocks.failed).toHaveBeenCalledWith(
      event,
      "OUTBOX_PUBLISH_FAILED"
    );
    expect(mocks.processed).not.toHaveBeenCalled();
  });
  it("processes an event successfully after a failed attempt", async () => {
    mocks.claim.mockResolvedValueOnce(event);
    mocks.enqueueNotification.mockRejectedValueOnce(
      new Error("Temporary failure")
    );
    dispatcher.start();
    await cycle();
    expect(mocks.failed).toHaveBeenCalledTimes(1);
    mocks.claim.mockResolvedValueOnce(event);
    await cycle();
    expect(mocks.enqueueNotification).toHaveBeenCalledTimes(2);
    expect(mocks.processed).toHaveBeenCalledTimes(1);
  });
  it("rejects invalid event payloads permanently", async () => {
    const invalid = {
      ...event,
      payload: {},
    };
    mocks.claim.mockResolvedValueOnce(invalid);
    dispatcher.start();
    await cycle();
    expect(mocks.failed).toHaveBeenCalledWith(
      invalid,
      "INVALID_OUTBOX_PAYLOAD",
      true
    );
    expect(mocks.enqueueNotification).not.toHaveBeenCalled();
  });
  it("rejects mismatched event types", async () => {
    const invalid = {
      ...event,
      eventType: "analytics.requested",
    };
    mocks.claim.mockResolvedValueOnce(invalid);
    dispatcher.start();
    await cycle();
    expect(mocks.failed).toHaveBeenCalledWith(
      invalid,
      "INVALID_OUTBOX_PAYLOAD",
      true
    );
  });
  it("does not publish when no event is available", async () => {
    dispatcher.start();
    await cycle();
    expect(mocks.enqueueNotification).not.toHaveBeenCalled();
    expect(mocks.processed).not.toHaveBeenCalled();
  });
  it("does not create duplicate polling loops", async () => {
    dispatcher.start();
    dispatcher.start();
    await cycle();
    expect(mocks.recover).toHaveBeenCalledTimes(1);
  });
  it("stops polling after shutdown", async () => {
    dispatcher.start();
    await cycle();
    await dispatcher.stop();
    mocks.claim.mockClear();
    await vi.advanceTimersByTimeAsync(5000);
    expect(mocks.claim).not.toHaveBeenCalled();
  });
});

