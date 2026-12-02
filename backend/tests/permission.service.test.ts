import { describe, it, expect } from "vitest";

import {
  OrganizationRole as R,
} from "../src/generated/prisma/enums";

import {
  PERMISSIONS as P,
} from "../src/modules/authorization/config/permissions.config";

import {
  getRolePermissions,
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  assertPermission,
} from "../src/modules/authorization/services/permission.service";

describe("Permission Service", () => {
  it("should grant all permissions to organization owners", () => {
    expect(
      getRolePermissions(R.ORGANIZATION_OWNER)
    ).toEqual(Object.values(P));
  });

  it.each([
    [R.PROJECT_MANAGER, P.PROJECT_CREATE, true],
    [R.PROJECT_MANAGER, P.PROJECT_UPDATE, true],
    [R.PROJECT_MANAGER, P.TASK_CREATE, true],
    [R.PROJECT_MANAGER, P.WORKFLOW_MANAGE, true],
    [R.PROJECT_MANAGER, P.ORGANIZATION_MANAGE, false],
    [R.PROJECT_MANAGER, P.MEMBERSHIP_MANAGE, false],
    [R.PROJECT_MANAGER, P.AUDIT_READ, false],

    [R.TEAM_MEMBER, P.PROJECT_READ, true],
    [R.TEAM_MEMBER, P.TASK_READ, true],
    [R.TEAM_MEMBER, P.TASK_UPDATE, true],
    [R.TEAM_MEMBER, P.COMMENT_CREATE, true],
    [R.TEAM_MEMBER, P.ATTACHMENT_CREATE, true],
    [R.TEAM_MEMBER, P.PROJECT_CREATE, false],
    [R.TEAM_MEMBER, P.PROJECT_UPDATE, false],
    [R.TEAM_MEMBER, P.TASK_CREATE, false],
    [R.TEAM_MEMBER, P.WORKFLOW_MANAGE, false],
    [R.TEAM_MEMBER, P.AUDIT_READ, false],

    [R.AUDITOR, P.AUDIT_READ, true],
    [R.AUDITOR, P.ANALYTICS_READ, true],
    [R.AUDITOR, P.PROJECT_READ, true],
    [R.AUDITOR, P.TASK_READ, true],
    [R.AUDITOR, P.TASK_UPDATE, false],
    [R.AUDITOR, P.COMMENT_CREATE, false],
    [R.AUDITOR, P.ATTACHMENT_CREATE, false],
    [R.AUDITOR, P.WORKFLOW_MANAGE, false],
  ] as const)(
    "%s permission %s should be %s",
    (role, permission, allowed) => {
      expect(
        hasPermission(role, permission)
      ).toBe(allowed);
    }
  );

  it.each([
    "UNKNOWN",
    "PLATFORM_ADMIN",
    "__proto__",
    "constructor",
    "toString",
  ])("should deny unknown role %s", (role) => {
    expect(
      getRolePermissions(role as R)
    ).toEqual([]);
  });

  it("should require every requested permission", () => {
    expect(
      hasAllPermissions(R.TEAM_MEMBER, [
        P.TASK_READ,
        P.TASK_UPDATE,
      ])
    ).toBe(true);
  });

  it("should reject missing required permissions", () => {
    expect(
      hasAllPermissions(R.TEAM_MEMBER, [
        P.TASK_READ,
        P.PROJECT_CREATE,
      ])
    ).toBe(false);
  });

  it("should reject an empty all-permissions request", () => {
    expect(
      hasAllPermissions(R.ORGANIZATION_OWNER, [])
    ).toBe(false);
  });

  it("should allow any matching permission", () => {
    expect(
      hasAnyPermission(R.AUDITOR, [
        P.TASK_UPDATE,
        P.AUDIT_READ,
      ])
    ).toBe(true);
  });

  it("should reject when no permission matches", () => {
    expect(
      hasAnyPermission(R.AUDITOR, [
        P.TASK_UPDATE,
        P.PROJECT_CREATE,
      ])
    ).toBe(false);
  });

  it("should reject an empty any-permission request", () => {
    expect(
      hasAnyPermission(R.ORGANIZATION_OWNER, [])
    ).toBe(false);
  });

  it("should allow permitted operations", () => {
    expect(() =>
      assertPermission(R.AUDITOR, P.AUDIT_READ)
    ).not.toThrow();
  });

  it("should throw a safe forbidden error", () => {
    expect(() =>
      assertPermission(R.AUDITOR, P.TASK_UPDATE)
    ).toThrow(
      expect.objectContaining({
        statusCode: 403,
        code: "INSUFFICIENT_PERMISSIONS",
      })
    );
  });

  it("should expose immutable permission arrays", () => {
    for (const role of Object.values(R)) {
      expect(
        Object.isFrozen(getRolePermissions(role))
      ).toBe(true);
    }
  });
});