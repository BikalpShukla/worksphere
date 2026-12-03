import { describe, expect, it } from "vitest";
import { canReadAuditLogs } from "./audit-permissions";
describe("Audit log permissions", () => {
  it.each(["organization", "auditor"])(
    "allows audit access for %s",
    workspace => {
      expect(canReadAuditLogs(workspace)).toBe(true);
    }
  );
  it.each([
    "platform",
    "manager",
    "member",
    "unknown",
    "",
    "admin",
  ])("denies audit access for %s", workspace => {
    expect(canReadAuditLogs(workspace)).toBe(false);
  });
});
