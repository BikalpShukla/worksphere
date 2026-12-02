import { describe, expect, it } from "vitest";
import {
  attachmentTypes,
  attachmentSizeLimit,
  validateAttachment,
  canUploadAttachment,
  canDeleteAttachment,
} from "./attachment-utils";
describe("Attachment validation", () => {
  it.each(attachmentTypes)(
    "accepts supported MIME type %s",
    type => {
      const file = new File(["content"], "sample", { type });
      expect(() => validateAttachment(file)).not.toThrow();
    }
  );
  it("rejects empty files", () => {
    const file = new File([], "empty.txt", {
      type: "text/plain",
    });
    expect(() => validateAttachment(file)).toThrow("Empty files");
  });
  it("rejects unsupported MIME types", () => {
    const file = new File(["content"], "sample.exe", {
      type: "application/octet-stream",
    });
    expect(() => validateAttachment(file)).toThrow("Unsupported");
  });
  it("accepts the maximum allowed file size", () => {
    const file = new File(
      [new Uint8Array(attachmentSizeLimit)],
      "large.pdf",
      { type: "application/pdf" }
    );
    expect(() => validateAttachment(file)).not.toThrow();
  });
  it("rejects files exceeding the size limit", () => {
    const file = new File(
      [new Uint8Array(attachmentSizeLimit + 1)],
      "large.pdf",
      { type: "application/pdf" }
    );
    expect(() => validateAttachment(file)).toThrow("10 MB");
  });
});
describe("Attachment permissions", () => {
  it.each(["organization", "manager", "member"])(
    "allows upload for %s",
    workspace => {
      expect(canUploadAttachment(workspace)).toBe(true);
    }
  );
  it.each(["auditor", "platform", "unknown"])(
    "denies upload for %s",
    workspace => {
      expect(canUploadAttachment(workspace)).toBe(false);
    }
  );
  it.each(["organization", "manager"])(
    "allows scoped deletion for %s",
    workspace => {
      expect(
        canDeleteAttachment(workspace, "uploader", "other")
      ).toBe(true);
    }
  );
  it("allows members to delete their own attachments", () => {
    expect(
      canDeleteAttachment("member", "member-1", "member-1")
    ).toBe(true);
  });
  it("denies deletion of another member's attachment", () => {
    expect(
      canDeleteAttachment("member", "member-1", "member-2")
    ).toBe(false);
  });
  it("denies deletion without a membership ID", () => {
    expect(
      canDeleteAttachment("member", "member-1", null)
    ).toBe(false);
  });
  it.each(["auditor", "platform", "unknown"])(
    "denies deletion for %s",
    workspace => {
      expect(
        canDeleteAttachment(workspace, "member-1", "member-1")
      ).toBe(false);
    }
  );
});
