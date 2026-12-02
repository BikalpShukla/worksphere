import {
  describe,
  expect,
  it,
} from "vitest";

import {
  getDashboardPath,
  ROLE_DASHBOARD_PATHS,
  ROLE_LABELS,
} from "./role-routing";

import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@/types/auth.types";

describe("Role-Based Dashboard Routing", () => {
  const cases: [
    OrganizationRole,
    string,
    string
  ][] = [
    [
      "ORGANIZATION_OWNER",
      "/organization/dashboard",
      "Organization Owner",
    ],
    [
      "PROJECT_MANAGER",
      "/manager/dashboard",
      "Project Manager",
    ],
    [
      "TEAM_MEMBER",
      "/member/dashboard",
      "Team Member",
    ],
    [
      "AUDITOR",
      "/auditor/dashboard",
      "Auditor",
    ],
  ];

  it.each(cases)(
    "should resolve dashboard for %s",
    (role, path) => {
      expect(getDashboardPath(role)).toBe(path);
    }
  );

  it.each(cases)(
    "should resolve role label for %s",
    (role, _path, label) => {
      expect(ROLE_LABELS[role]).toBe(label);
    }
  );

  it("should configure every organization role", () => {
    expect(
      Object.keys(ROLE_DASHBOARD_PATHS).sort()
    ).toEqual(
      Object.values(ORGANIZATION_ROLES).sort()
    );
  });

  it("should configure labels for every organization role", () => {
    expect(
      Object.keys(ROLE_LABELS).sort()
    ).toEqual(
      Object.values(ORGANIZATION_ROLES).sort()
    );
  });

  it("should provide unique dashboard routes", () => {
    const paths = Object.values(
      ROLE_DASHBOARD_PATHS
    );

    expect(new Set(paths).size).toBe(paths.length);
  });

  it("should keep platform administration separate", () => {
    expect(
      Object.values(ROLE_DASHBOARD_PATHS)
    ).not.toContain("/platform/dashboard");
  });

  it("should freeze dashboard configuration", () => {
    expect(
      Object.isFrozen(ROLE_DASHBOARD_PATHS)
    ).toBe(true);
  });

  it("should freeze role label configuration", () => {
    expect(
      Object.isFrozen(ROLE_LABELS)
    ).toBe(true);
  });
});