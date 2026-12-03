import { describe, expect, it } from "vitest";
import { canReadNotifications } from "./notification-permissions";
describe("Notification permissions", () => {
  it.each([
    "organization",
    "manager",
    "member",
  ])("allows notifications for %s", workspace => {
    expect(canReadNotifications(workspace)).toBe(true);
  });
  it.each([
    "auditor",
    "platform",
    "unknown",
    "",
    "admin",
  ])("denies notifications for %s", workspace => {
    expect(canReadNotifications(workspace)).toBe(false);
  });
});
