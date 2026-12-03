import { describe, expect, it } from "vitest";
import { canReadAnalytics } from "./analytics-permissions";
describe("Analytics permissions", () => {
  it.each([
    "organization",
    "manager",
    "auditor",
  ])("allows analytics for %s", workspace => {
    expect(canReadAnalytics(workspace)).toBe(true);
  });
  it.each([
    "member",
    "platform",
    "unknown",
    "",
    "admin",
  ])("denies analytics for %s", workspace => {
    expect(canReadAnalytics(workspace)).toBe(false);
  });
});
