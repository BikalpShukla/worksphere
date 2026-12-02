import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";
const mocks = vi.hoisted(() => ({
  inspectStorageObject: vi.fn(),
  deleteObject: vi.fn(),
  findRecoveryCandidates: vi.fn(),
  markStaleAttachmentFailed: vi.fn(),
}));
vi.mock(
  "../src/modules/storage/services/storage.service",
  () => ({
    inspectStorageObject: mocks.inspectStorageObject,
    deleteObject: mocks.deleteObject,
  })
);
vi.mock(
  "../src/modules/attachments/repositories/attachment-recovery.repository",
  () => ({
    findRecoveryCandidates: mocks.findRecoveryCandidates,
    markStaleAttachmentFailed: mocks.markStaleAttachmentFailed,
  })
);
import {
  recoverAttachment,
  runAttachmentRecovery,
} from "../src/modules/attachments/services/attachment-recovery.service";
import type {
  RecoveryCandidate,
} from "../src/modules/attachments/repositories/attachment-recovery.repository";
function candidate(
  status: RecoveryCandidate["status"] = "PENDING"
): RecoveryCandidate {
  return {
    id: "attachment-1",
    organizationId: "organization-1",
    taskId: "task-1",
    storageKey:
      "organization-1/project-1/task-1/attachment-1",
    status,
    fileSize: 100n,
    checksum: "checksum",
    task: {
      projectId: "project-1",
    },
    updatedAt: new Date(0),
  } as RecoveryCandidate;
}
describe("Attachment recovery", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.inspectStorageObject.mockResolvedValue(null);
    mocks.deleteObject.mockResolvedValue(undefined);
    mocks.markStaleAttachmentFailed.mockResolvedValue(true);
    mocks.findRecoveryCandidates.mockResolvedValue([]);
  });
  it("marks stale missing uploads as failed", async () => {
    const item = candidate();
    await recoverAttachment(item);
    expect(mocks.markStaleAttachmentFailed)
      .toHaveBeenCalledWith(item);
    expect(mocks.deleteObject)
      .not.toHaveBeenCalled();
  });
  it("preserves existing pending objects", async () => {
    mocks.inspectStorageObject.mockResolvedValue({
      fileSize: 100,
      checksum: "checksum",
    });
    await recoverAttachment(candidate());
    expect(mocks.deleteObject)
      .not.toHaveBeenCalled();
    expect(mocks.markStaleAttachmentFailed)
      .not.toHaveBeenCalled();
  });
  it.each(["FAILED", "DELETED"] as const)(
    "cleans remaining objects for %s attachments",
    async status => {
      mocks.inspectStorageObject.mockResolvedValue({
        fileSize: 100,
        checksum: "checksum",
      });
      const item = candidate(status);
      await recoverAttachment(item);
      expect(mocks.deleteObject)
        .toHaveBeenCalledWith(item.storageKey);
    }
  );
  it("does not delete missing objects", async () => {
    await recoverAttachment(candidate("DELETED"));
    expect(mocks.deleteObject)
      .not.toHaveBeenCalled();
  });
  it("never changes state on storage failure", async () => {
    mocks.inspectStorageObject.mockRejectedValue(
      new Error("Storage unavailable")
    );
    await expect(
      recoverAttachment(candidate())
    ).rejects.toThrow();
    expect(mocks.markStaleAttachmentFailed)
      .not.toHaveBeenCalled();
    expect(mocks.deleteObject)
      .not.toHaveBeenCalled();
  });
  it("rejects mismatched tenant storage keys", async () => {
    const item = candidate();
    item.storageKey = "another-tenant/object";
    await expect(
      recoverAttachment(item)
    ).rejects.toThrow("INVALID_RECOVERY_STORAGE_KEY");
    expect(mocks.inspectStorageObject)
      .not.toHaveBeenCalled();
  });
  it("handles an empty recovery batch", async () => {
    await runAttachmentRecovery();
    expect(mocks.findRecoveryCandidates)
      .toHaveBeenCalledTimes(1);
  });
  it("does not start recovery after shutdown", async () => {
    await runAttachmentRecovery(() => true);
    expect(mocks.findRecoveryCandidates)
      .not.toHaveBeenCalled();
  });
});
